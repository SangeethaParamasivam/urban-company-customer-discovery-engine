import argparse
import concurrent.futures
import csv
import datetime
import json
import os
import re
import subprocess
import sys
import threading
import time

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
WF = os.path.join(ROOT, 'discovery-engine', 'workflows')
DEFAULT_INPUT = os.path.join(ROOT, 'research_input', 'N8n-testdata_ELIGIBLE_INPUT_1480_rows.csv')
DEFAULT_PROMPT = os.path.join(WF, '_extracted_prompt.txt')
DEFAULT_CHECKPOINT = os.path.join(ROOT, 'discovery-engine', 'data', 'audit', 'opencode_checkpoint.jsonl')
OPENCODE_EXE = r'C:\Users\Welcome\AppData\Roaming\npm\node_modules\opencode-ai\bin\opencode.exe'
KEYS = [
    'reviewId', 'theme', 'subtheme', 'sentiment', 'customerNeed', 'expectation', 'trigger',
    'painPoint', 'experience', 'repeatBookingImpact', 'repeatBookingReason', 'nonReturnSignal',
    'returnBehaviour', 'alternative', 'unmetNeed', 'segmentContext', 'severity',
    'opportunityScore', 'quote', 'confidence'
]
INSTA = ['instahelp', 'insta help', 'insta-help', 'insta maid', 'insta-maid', 'insta active', 'insta-active']
lock = threading.Lock()


def load_rows(path):
    with open(path, 'r', encoding='utf-8-sig', newline='') as f:
        rows = list(csv.DictReader(f))
    out = []
    for r in rows:
        rid = str(r.get('Review ID') or '').strip()
        text = (str(r.get('Title') or '') + '\n' + str(r.get('Review') or '')).strip()
        low = text.lower()
        if not rid or not text or any(p in low for p in INSTA):
            continue
        out.append({
            'reviewId': rid,
            'reviewText': text,
            'rating': str(r.get('Rating') or ''),
            'source': str(r.get('Source') or ''),
            'date': str(r.get('Date') or ''),
            'reviewUrl': str(r.get('Review URL') or '')
        })
    return out


def load_done(path):
    done = {}
    if not os.path.exists(path):
        return done
    with open(path, 'r', encoding='utf-8', errors='ignore') as f:
        for line in f:
            try:
                obj = json.loads(line)
                if obj.get('reviewId'):
                    done[str(obj['reviewId'])] = obj
            except Exception:
                pass
    return done


def make_prompt(spec, reviews, extra=''):
    p1 = spec.index('## 8. INPUT')
    p2 = spec.index('## 9. FINAL VALIDATION')
    p3 = spec.index('## 10. OUTPUT')
    head = spec[:p1].replace('analyze ONE Urban Company', 'analyze a batch of Urban Company')
    validation = spec[p2:p3]
    if extra:
        head = head + '\n' + extra + '\n'
    template = '''## 10. OUTPUT

Return ONLY one valid JSON array with exactly {n} objects, one for every item in BATCH INPUT, in the same order. No markdown, explanations, comments, code fences or text outside the array. Each object must contain exactly these 20 keys in exactly this order:

[
  {{
    "reviewId": "copy from that item",
    "theme": "REPLACE",
    "subtheme": "REPLACE",
    "sentiment": "REPLACE",
    "customerNeed": "Not mentioned",
    "expectation": "Not mentioned",
    "trigger": "Not mentioned",
    "painPoint": "Not mentioned",
    "experience": "REPLACE",
    "repeatBookingImpact": "Unclear",
    "repeatBookingReason": "Not mentioned",
    "nonReturnSignal": "Not mentioned",
    "returnBehaviour": "Not mentioned",
    "alternative": "Not mentioned",
    "unmetNeed": "Not mentioned",
    "segmentContext": "Not mentioned",
    "severity": 0,
    "opportunityScore": null,
    "quote": "REPLACE",
    "confidence": "High"
  }}
]

Every object must follow all rules above. The array must contain exactly one object per input item. Do not merge items, omit items or add extra keys.
'''.format(n=len(reviews))
    inp = '''## 8. INPUT

You will receive a JSON array under BATCH INPUT. Each element is one separate review with reviewId, reviewText, rating and source. Analyse each element independently using ONLY that element's reviewText. Do not carry any fact, quote, label, trigger, event or customer detail from one element to another. The reviewText in each item is authoritative: copy the quote from its serialized value exactly, including punctuation, apostrophes, casing and Unicode characters.

BATCH INPUT:
''' + json.dumps(reviews, ensure_ascii=False, indent=2) + '\n\n'
    return head + inp + validation + template


def extract_json(text):
    text = re.sub(r'\x1b\[[0-9;]*m', '', text)
    m = re.search(r'(?m)^[ \t]*\[[ \t]*\r?\n[ \t]*\{', text)
    if not m:
        return None
    start = m.start()
    end = text.rfind(']')
    if end <= start:
        return None
    try:
        return json.loads(text[start:end + 1])
    except Exception:
        return None


def valid_shape(obj):
    return isinstance(obj, dict) and list(obj.keys()) == KEYS


def call_model(model, prompt_path, raw_path, timeout):
    cmd = [OPENCODE_EXE, 'run', '-m', model, 'Follow the attached prompt exactly.', '-f', prompt_path, '--dir', ROOT]
    proc = subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8', errors='ignore', timeout=timeout)
    output = (proc.stdout or '') + '\n' + (proc.stderr or '')
    os.makedirs(os.path.dirname(raw_path), exist_ok=True)
    with open(raw_path, 'w', encoding='utf-8') as f:
        f.write(output)
    return extract_json(output)


def write_checkpoint(checkpoint, records):
    with lock:
        with open(checkpoint, 'a', encoding='utf-8') as f:
            for rec in records:
                f.write(json.dumps(rec, ensure_ascii=False) + '\n')
                f.flush()


def process_batch(args):
    idx, reviews, models, spec, workdir, checkpoint, timeout, attempt = args
    expected = {r['reviewId'] for r in reviews}
    batch_id = 'batch_%05d_try%d' % (idx, attempt)
    extra = 'ADDITIONAL STRICT REMINDER: Return one object for EVERY input item. Copy each quote exactly as a continuous substring of that item\'s reviewText. If a quote is not an exact substring, replace it with a shorter exact substring before output.' if attempt else ''
    prompt = make_prompt(spec, reviews, extra)
    prompt_path = os.path.join(workdir, batch_id + '.prompt.md')
    raw_path = os.path.join(workdir, batch_id + '.raw.txt')
    with open(prompt_path, 'w', encoding='utf-8') as f:
        f.write(prompt)
    model = models[(idx + attempt) % len(models)]
    try:
        parsed = call_model(model, prompt_path, raw_path, timeout)
    except Exception as e:
        with open(os.path.join(workdir, batch_id + '.error.txt'), 'w', encoding='utf-8') as f:
            f.write(str(e))
        return {'batch': idx, 'attempt': attempt, 'model': model, 'ok': False, 'error': str(e), 'missing': sorted(expected), 'expected_ids': sorted(expected)}
    if not isinstance(parsed, list):
        return {'batch': idx, 'attempt': attempt, 'model': model, 'ok': False, 'error': 'No JSON array extracted', 'missing': sorted(expected), 'expected_ids': sorted(expected)}
    by_id = {}
    for obj in parsed:
        if valid_shape(obj) and str(obj.get('reviewId')) in expected:
            by_id.setdefault(str(obj['reviewId']), obj)
    missing = sorted(expected - set(by_id))
    stamp = datetime.datetime.now(datetime.timezone.utc).isoformat()
    records = [{
        'reviewId': rid,
        'text': json.dumps(obj, ensure_ascii=False),
        'model': model,
        'batch': idx,
        'attempt': attempt,
        'timestamp': stamp
    } for rid, obj in by_id.items()]
    if records:
        write_checkpoint(checkpoint, records)
    return {'batch': idx, 'attempt': attempt, 'model': model, 'ok': not missing, 'written': len(records), 'missing': missing, 'expected_ids': sorted(expected)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--input', default=DEFAULT_INPUT)
    ap.add_argument('--checkpoint', default=DEFAULT_CHECKPOINT)
    ap.add_argument('--prompt', default=DEFAULT_PROMPT)
    ap.add_argument('--models', default='opencode/deepseek-v4.1-flash-free')
    ap.add_argument('--batch-size', type=int, default=8)
    ap.add_argument('--start', type=int, default=0)
    ap.add_argument('--limit', type=int, default=0)
    ap.add_argument('--workers', type=int, default=4)
    ap.add_argument('--attempts', type=int, default=2)
    ap.add_argument('--timeout', type=int, default=900)
    ns = ap.parse_args()

    spec = open(ns.prompt, encoding='utf-8').read()
    rows = load_rows(ns.input)
    done = load_done(ns.checkpoint)
    pending = [r for r in rows if r['reviewId'] not in done]
    if ns.start:
        pending = pending[ns.start:]
    if ns.limit:
        pending = pending[:ns.limit]
    batches = [pending[i:i + ns.batch_size] for i in range(0, len(pending), ns.batch_size)]
    workdir = os.path.join(os.path.dirname(ns.checkpoint), 'opencode_batches')
    os.makedirs(workdir, exist_ok=True)
    models = [m.strip() for m in ns.models.split(',') if m.strip()]
    print('rows=%d already_done=%d pending=%d batches=%d workers=%d models=%d' % (
        len(rows), len(done), len(pending), len(batches), ns.workers, len(models)), flush=True)

    pending_by_id = {r['reviewId']: r for r in pending}
    remaining = batches
    for attempt in range(ns.attempts):
        if not remaining:
            break
        tasks = []
        for bi, batch in enumerate(remaining):
            tasks.append((bi + attempt * 10000, batch, models, spec, workdir, ns.checkpoint, ns.timeout, attempt))
        results = []
        with concurrent.futures.ThreadPoolExecutor(max_workers=ns.workers) as ex:
            futs = [ex.submit(process_batch, t) for t in tasks]
            for fut in concurrent.futures.as_completed(futs):
                res = fut.result()
                results.append(res)
                print('batch=%d try=%d model=%s ok=%s written=%s missing=%d' % (
                    res['batch'], res['attempt'], res['model'], res['ok'], res.get('written', 0), len(res.get('missing', []))), flush=True)
        done_now = load_done(ns.checkpoint)
        missing_ids = []
        for res in results:
            missing_ids.extend(res.get('missing', []))
        next_batches = []
        retry_ids = sorted({rid for rid in missing_ids if rid in pending_by_id and rid not in done_now})
        for i in range(0, len(retry_ids), ns.batch_size):
            next_batches.append([pending_by_id[rid] for rid in retry_ids[i:i + ns.batch_size]])
        remaining = next_batches
    done = load_done(ns.checkpoint)
    print('FINAL checkpoint=%d pending_remaining=%d' % (len(done), len(rows) - len(done)), flush=True)


if __name__ == '__main__':
    main()
