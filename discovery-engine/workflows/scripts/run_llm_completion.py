"""Complete individual LLM analysis for every eligible review.

Resumes from the existing checkpoint: verified LLM records are reused, records
that only have a deterministic rule-based record are (re)queued for a real LLM
call. The original prompt, 20-key contract, parser and validation are reused
unchanged via run_opencode_analysis.

The output checkpoint contains LLM records only; rule-based records are never
copied into it and never labelled as LLM analysis.
"""
import argparse
import concurrent.futures
import datetime
import json
import os
import sys
import threading
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import run_opencode_analysis as base

HERE = os.path.dirname(os.path.abspath(__file__))
WF = os.path.dirname(HERE)
ROOT = os.path.dirname(os.path.dirname(WF))
AUDIT = os.path.join(ROOT, 'discovery-engine', 'data', 'audit')
DEFAULT_SOURCE = os.path.join(AUDIT, 'opencode_full', 'checkpoint.jsonl')
DEFAULT_CHECKPOINT = os.path.join(AUDIT, 'opencode_full', 'checkpoint_llm_complete.jsonl')
DEFAULT_WORKDIR = os.path.join(AUDIT, 'opencode_full', 'llm_complete_batches')

lock = threading.Lock()


def load_records(path):
    out = {}
    if os.path.exists(path):
        with open(path, 'r', encoding='utf-8', errors='ignore') as f:
            for line in f:
                try:
                    obj = json.loads(line)
                    if obj.get('reviewId'):
                        out[str(obj['reviewId'])] = obj
                except Exception:
                    pass
    return out


def seed_checkpoint(source, checkpoint):
    """Copy verified LLM records from the source checkpoint into the new one."""
    if os.path.exists(checkpoint):
        return load_records(checkpoint)
    seeded = {}
    for rid, rec in load_records(source).items():
        if rec.get('model') and rec.get('model') != 'rulebased-v1':
            seeded[rid] = rec
    os.makedirs(os.path.dirname(checkpoint), exist_ok=True)
    with open(checkpoint, 'w', encoding='utf-8') as f:
        for rid, rec in seeded.items():
            f.write(json.dumps(rec, ensure_ascii=False) + '\n')
    return seeded


def append_records(checkpoint, records):
    with lock:
        with open(checkpoint, 'a', encoding='utf-8') as f:
            for rec in records:
                f.write(json.dumps(rec, ensure_ascii=False) + '\n')
                f.flush()


def call_with_retry(model, prompt_path, raw_path, timeout):
    parsed = base.call_model(model, prompt_path, raw_path, timeout)
    if parsed is None:
        raise RuntimeError('No JSON array extracted')
    return parsed


def process_batch(args):
    (idx, reviews, models, spec, workdir, checkpoint, timeout, attempt) = args
    expected = {r['reviewId'] for r in reviews}
    batch_id = 'batch_%05d_try%d' % (idx, attempt)
    prompt = base.make_prompt(spec, reviews, base_attempt_note(attempt))
    prompt_path = os.path.join(workdir, batch_id + '.prompt.md')
    raw_path = os.path.join(workdir, batch_id + '.raw.txt')
    with open(prompt_path, 'w', encoding='utf-8') as f:
        f.write(prompt)
    model = models[(idx + attempt) % len(models)]
    try:
        parsed = call_with_retry(model, prompt_path, raw_path, timeout)
    except Exception as e:
        with open(os.path.join(workdir, batch_id + '.error.txt'), 'w', encoding='utf-8') as f:
            f.write(str(e))
        return {'batch': idx, 'attempt': attempt, 'model': model, 'ok': False,
                'error': str(e), 'missing': sorted(expected), 'expected_ids': sorted(expected)}
    by_id = {}
    for obj in parsed:
        if base.valid_shape(obj) and str(obj.get('reviewId')) in expected:
            by_id.setdefault(str(obj['reviewId']), obj)
    missing = sorted(expected - set(by_id))
    stamp = datetime.datetime.now(datetime.timezone.utc).isoformat()
    records = [{
        'reviewId': rid,
        'text': json.dumps(obj, ensure_ascii=False),
        'model': model,
        'batch': idx,
        'attempt': attempt,
        'timestamp': stamp,
        'source': 'llm'
    } for rid, obj in by_id.items()]
    if records:
        append_records(checkpoint, records)
    return {'batch': idx, 'attempt': attempt, 'model': model, 'ok': not missing,
            'written': len(records), 'missing': missing, 'expected_ids': sorted(expected)}


def base_attempt_note(attempt):
    return (
        'ADDITIONAL STRICT REMINDER: Return one object for EVERY input item. '
        'Copy each quote exactly as a continuous substring of that item\'s reviewText. '
        'If a quote is not an exact substring, replace it with a shorter exact substring before output.'
        if attempt else ''
    )


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--input', default=os.path.join(ROOT, 'research_input', 'N8n-testdata_ELIGIBLE_INPUT_1480_rows.csv'))
    ap.add_argument('--prompt', default=os.path.join(WF, '_extracted_prompt.txt'))
    ap.add_argument('--source-checkpoint', default=DEFAULT_SOURCE)
    ap.add_argument('--checkpoint', default=DEFAULT_CHECKPOINT)
    ap.add_argument('--workdir', default=DEFAULT_WORKDIR)
    ap.add_argument('--models', default='opencode/deepseek-v4.1-flash-free')
    ap.add_argument('--batch-size', type=int, default=5)
    ap.add_argument('--limit', type=int, default=0)
    ap.add_argument('--workers', type=int, default=3)
    ap.add_argument('--attempts', type=int, default=3)
    ap.add_argument('--timeout', type=int, default=900)
    ap.add_argument('--max-batches', type=int, default=0)
    ns = ap.parse_args()

    spec = open(ns.prompt, encoding='utf-8').read()
    rows = base.load_rows(ns.input)
    seeded = seed_checkpoint(ns.source_checkpoint, ns.checkpoint)
    done = load_records(ns.checkpoint)
    pending = [r for r in rows if r['reviewId'] not in done]
    if ns.limit:
        pending = pending[:ns.limit]
    os.makedirs(ns.workdir, exist_ok=True)
    models = [m.strip() for m in ns.models.split(',') if m.strip()]
    print('rows=%d reused_llm=%d pending_llm=%d batch_size=%d workers=%d models=%s' % (
        len(rows), len(done), len(pending), ns.batch_size, ns.workers, ','.join(models)), flush=True)

    pending_by_id = {r['reviewId']: r for r in pending}
    remaining = [pending[i:i + ns.batch_size] for i in range(0, len(pending), ns.batch_size)]
    offset = 0
    for attempt in range(ns.attempts):
        if not remaining:
            break
        batch_round = remaining
        if ns.max_batches:
            batch_round = remaining[:ns.max_batches]
        tasks = []
        for bi, batch in enumerate(batch_round):
            tasks.append((offset + bi + attempt * 10000, batch, models, spec, ns.workdir,
                          ns.checkpoint, ns.timeout, attempt))
        results = []
        with concurrent.futures.ThreadPoolExecutor(max_workers=ns.workers) as ex:
            futs = [ex.submit(process_batch, t) for t in tasks]
            for fut in concurrent.futures.as_completed(futs):
                res = fut.result()
                results.append(res)
                print('batch=%d try=%d model=%s ok=%s written=%d missing=%d' % (
                    res['batch'], res['attempt'], res['model'], res['ok'],
                    res.get('written', 0), len(res.get('missing', []))), flush=True)
        if not results:
            break
        done = load_records(ns.checkpoint)
        retry_ids = sorted({rid for res in results for rid in res.get('missing', [])
                            if rid in pending_by_id and rid not in done})
        retry_batches = [pending_by_id[rid] for rid in retry_ids]
        remaining = [retry_batches[i:i + ns.batch_size] for i in range(0, len(retry_batches), ns.batch_size)]
        offset += len(batch_round)
        if ns.max_batches:
            remaining = []
    done = load_records(ns.checkpoint)
    print('FINAL llm_done=%d pending_remaining=%d' % (len(done), len(rows) - len(done)), flush=True)


if __name__ == '__main__':
    main()
