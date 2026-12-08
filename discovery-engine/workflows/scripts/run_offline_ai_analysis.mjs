import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..', '..');
const WF = path.resolve(__dirname, '..');
const SRC = path.join(WF, 'src');

function read(p) { return fs.readFileSync(p, 'utf8'); }
function loadCode(name) {
  const code = read(path.join(SRC, name));
  return new Function('items', '$', 'const $input = {all:()=>items};\n' + code);
}

const cleanReviews = loadCode('clean_reviews.js');
const parseAnalysis = loadCode('parse_analysis.js');
const aggregateResults = loadCode('aggregate_results.js');
const evidenceLog = loadCode('evidence_log.js');
const biasAnalysis = loadCode('bias_analysis.js');

function parseCSV(text) {
  const rows = []; let i = 0; let field = ''; let row = []; let inQ = false;
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
  while (i < text.length) {
    const c = text[i];
    if (inQ) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i += 2; continue; }
      if (c === '"') { inQ = false; i++; continue; }
      field += c; i++; continue;
    } else {
      if (c === '"') { inQ = true; i++; continue; }
      if (c === ',') { row.push(field); field = ''; i++; continue; }
      if (c === '\r') { i++; continue; }
      if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
      field += c; i++; continue;
    }
  }
  if (field.length > 0 || row.length > 0) { row.push(field); rows.push(row); }
  const headers = rows.shift().map(h => h.trim());
  return rows.filter(r => r.length && !(r.length === 1 && r[0] === '')).map(r => {
    const obj = {}; headers.forEach((h, idx) => obj[h] = r[idx] ?? ''); return obj;
  });
}

function toCSV(rows, columns) {
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    if (/[",\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  };
  const lines = [columns.join(',')];
  for (const r of rows) { lines.push(columns.map(c => esc(r[c] ?? '')).join(',')); }
  return lines.join('\n') + '\n';
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function ollamaGenerate(prompt, model) {
  const body = { model, prompt, stream: false, options: { temperature: 0, num_predict: 350 }, format: 'json' };
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), 120000);
  try {
    const res = await fetch('http://localhost:11434/api/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: controller.signal });
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`Ollama HTTP ${res.status}: ${txt.slice(0, 200)}`);
    }
    const data = await res.json();
    return data.response || '';
  } finally { clearTimeout(t); }
}

function makeDollar(context) {
  return function $(name) {
    return { all: () => context[name] || [] };
  };
}

async function main() {
  const args = process.argv.slice(2);
  const getArg = (k, def) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : def; };
  const input = path.resolve(ROOT, getArg('--input', 'research_input/N8n-testdata_ELIGIBLE_INPUT_1480_rows.csv'));
  const outDir = path.resolve(ROOT, getArg('--out', 'discovery-engine/dashboard/data/public'));
  const checkpointPath = path.resolve(ROOT, getArg('--checkpoint', 'discovery-engine/data/audit/ai_analysis_checkpoint.jsonl'));
  const model = getArg('--model', 'qwen2.5:3b');
  const limit = parseInt(getArg('--limit', '0') || '0', 10);
  const start = parseInt(getArg('--start', '0') || '0', 10);
  const promptFile = getArg('--prompt', '_compact_prompt.txt');
  const promptTemplate = read(path.join(WF, promptFile));
  console.log(`Prompt: ${promptFile} (${promptTemplate.length} chars)`);

  fs.mkdirSync(path.dirname(checkpointPath), { recursive: true });
  fs.mkdirSync(outDir, { recursive: true });

  const raw = parseCSV(read(input));
  console.log(`Input rows: ${raw.length}`);

  const cleaned = cleanReviews(raw.map(j => ({ json: j })), makeDollar({}));
  console.log(`Cleaned: ${cleaned.length}`);

  const seen = new Set();
  const deduped = [];
  for (const item of cleaned) {
    const id = String(item.json.reviewId ?? '').trim();
    if (!id || seen.has(id)) continue;
    seen.add(id); deduped.push(item);
  }
  console.log(`Deduped: ${deduped.length}`);

  const instaPatterns = ['instahelp', 'insta help', 'insta-help', 'insta maid', 'insta-maid', 'insta active', 'insta-active'];
  const filtered = deduped.filter(item => {
    const t = String(item.json.reviewText || '').toLowerCase();
    return !instaPatterns.some(p => t.includes(p));
  });
  console.log(`After InstaHelp filter: ${filtered.length}`);

  const limited = (limit > 0 ? filtered.slice(start, start + limit) : filtered.slice(start));
  console.log(`To process: ${limited.length} (start=${start}, limit=${limit || 'ALL'})`);

  const done = new Map();
  if (fs.existsSync(checkpointPath)) {
    const lines = read(checkpointPath).split(/\r?\n/).filter(Boolean);
    for (const line of lines) {
      try { const obj = JSON.parse(line); if (obj && obj.reviewId) done.set(obj.reviewId, obj); } catch {}
    }
    console.log(`Checkpoint loaded: ${done.size}`);
  }

  const checkpointStream = fs.createWriteStream(checkpointPath, { flags: 'a' });
  const llmOutputs = [];
  let processed = 0;
  for (let idx = 0; idx < limited.length; idx++) {
    const src = limited[idx].json;
    const reviewId = String(src.reviewId);
    if (done.has(reviewId)) {
      const cached = done.get(reviewId);
      llmOutputs.push({ json: { text: cached.text, _cached: true }, pairedItem: { item: idx } });
      continue;
    }
    const prompt = promptTemplate
      .replaceAll('{{ $json.reviewId }}', String(src.reviewId ?? ''))
      .replaceAll('{{ $json.reviewText }}', String(src.reviewText ?? ''))
      .replaceAll('{{ $json.rating }}', String(src.rating ?? ''))
      .replaceAll('{{ $json.source }}', String(src.source ?? ''));
    let text = '';
    let err = '';
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        console.log(`Analyzing ${idx + 1}/${limited.length}: ${reviewId}`);
        text = await ollamaGenerate(prompt, model);
        if (!text || !text.trim()) throw new Error('empty response');
        err = ''; break;
      } catch (e) {
        err = String(e.message || e);
        console.error(`[${idx + 1}/${limited.length}] ${reviewId} attempt ${attempt} failed: ${err}`);
        await sleep(500 * attempt);
      }
    }
    const rec = { reviewId, text: text || '', error: err, ts: new Date().toISOString() };
    checkpointStream.write(JSON.stringify(rec) + '\n');
    done.set(reviewId, rec);
    llmOutputs.push({ json: { text: text || (err ? `{"error":"${err.replace(/"/g, '')}"}` : '') }, pairedItem: { item: idx } });
    processed++;
    if (processed % 5 === 0) console.log(`Processed ${processed} new / ${idx + 1} total this run / cache ${done.size}`);
    await sleep(50);
  }
  checkpointStream.end();

  console.log(`LLM done. new=${processed} totalOutputs=${llmOutputs.length}`);

  const limitContext = limited.map(item => ({ json: item.json }));
  const parsed = parseAnalysis(llmOutputs, makeDollar({ Limit: limitContext }));
  console.log(`Parsed: ${parsed.length}`);
  const valid = parsed.filter(x => x.json.analysisStatus === 'Valid').length;
  const incomplete = parsed.filter(x => x.json.analysisStatus === 'Incomplete').length;
  const parseFailed = parsed.filter(x => x.json.analysisStatus === 'Parse failed').length;
  console.log(`Valid=${valid} Incomplete=${incomplete} ParseFailed=${parseFailed}`);

  const evidence = evidenceLog(parsed, makeDollar({}));
  const aggregate = aggregateResults(parsed, makeDollar({}));
  const bias = biasAnalysis(parsed, makeDollar({
    'Get row(s) in sheet': raw.map(j => ({ json: j })),
    'Clean Reviews': cleaned,
    'Remove Duplicates': deduped,
    'Filter InstaHelp': filtered,
    'Limit': limitContext,
  }));

  const evidenceCols = ['ReviewID', 'ReviewText', 'Source', 'Date', 'ReviewURL', 'Rating', 'Theme', 'Subtheme', 'Sentiment', 'CustomerNeed', 'Expectation', 'Trigger', 'PainPoint', 'Experience', 'RepeatBookingImpact', 'RepeatBookingReason', 'NonReturnSignal', 'ReturnBehaviour', 'Alternative', 'UnmetNeed', 'SegmentContext', 'OpportunityScore', 'EvidenceQuote', 'Confidence', 'HumanReviewFlag'];
  const aggCols = ['Theme', 'Subtheme', 'Mentions', 'NegativeMentions', 'PositiveMentions', 'NeutralMentions', 'AverageSeverity', 'ThemePriorityScore', 'CustomerNeeds', 'CustomerExpectations', 'PainPoints', 'UnmetNeeds', 'ReturnBookingSignals', 'Alternatives', 'SampleQuotes', 'AverageOpportunityScore'];
  const biasCols = ['TotalAnalyzedReviews', 'NegativeReviews', 'PositiveReviews', 'NeutralReviews', 'SentimentDistribution', 'BiasObservation', 'ValidationMethod'];

  fs.writeFileSync(path.join(outDir, 'evidence_log.csv'), toCSV(evidence.map(x => x.json), evidenceCols), 'utf8');
  fs.writeFileSync(path.join(outDir, 'analysis_results.csv'), toCSV(aggregate.map(x => x.json), aggCols), 'utf8');
  fs.writeFileSync(path.join(outDir, 'dashboard_bias.csv'), toCSV(bias.map(x => x.json), biasCols), 'utf8');
  const summary = { inputRows: raw.length, cleaned: cleaned.length, deduped: deduped.length, filtered: filtered.length, processed: limited.length, valid, incomplete, parseFailed, aggregateGroups: aggregate.length, model, checkpointPath, timestamp: new Date().toISOString() };
  fs.writeFileSync(path.join(outDir, 'latest_test_run_summary.json'), JSON.stringify(summary, null, 2), 'utf8');
  console.log('Wrote outputs to', outDir);
  console.log(JSON.stringify(summary, null, 2));
}

main().catch(e => { console.error(e); process.exit(1); });
