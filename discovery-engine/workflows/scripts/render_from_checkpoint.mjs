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
  const esc = (v) => { const s = v === null || v === undefined ? '' : String(v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const lines = [columns.join(',')];
  for (const r of rows) lines.push(columns.map(c => esc(r[c] ?? '')).join(','));
  return lines.join('\n') + '\n';
}
function makeDollar(context) { return function $(name) { return { all: () => context[name] || [] }; }; }

const args = process.argv.slice(2);
const getArg = (k, def) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : def; };
const input = path.resolve(ROOT, getArg('--input', 'research_input/N8n-testdata_ELIGIBLE_INPUT_1480_rows.csv'));
const outDir = path.resolve(ROOT, getArg('--out', 'discovery-engine/dashboard/data/public'));
const checkpointPath = path.resolve(ROOT, getArg('--checkpoint', 'discovery-engine/data/audit/full_ai_checkpoint.jsonl'));
const onlyCompleted = getArg('--only-completed', 'false') === 'true';

const raw = parseCSV(read(input));
const cleaned = cleanReviews(raw.map(j => ({ json: j })), makeDollar({}));
const seen = new Set(); const deduped = [];
for (const item of cleaned) { const id = String(item.json.reviewId ?? '').trim(); if (!id || seen.has(id)) continue; seen.add(id); deduped.push(item); }
const instaPatterns = ['instahelp', 'insta help', 'insta-help', 'insta maid', 'insta-maid', 'insta active', 'insta-active'];
const filtered = deduped.filter(item => { const t = String(item.json.reviewText || '').toLowerCase(); return !instaPatterns.some(p => t.includes(p)); });

const done = new Map();
if (fs.existsSync(checkpointPath)) {
  for (const line of read(checkpointPath).split(/\r?\n/).filter(Boolean)) {
    try { const obj = JSON.parse(line); if (obj && obj.reviewId) done.set(obj.reviewId, obj); } catch {}
  }
}
console.log(`Input=${raw.length} cleaned=${cleaned.length} deduped=${deduped.length} filtered=${filtered.length} checkpoint=${done.size}`);

let limited = filtered;
if (onlyCompleted) limited = filtered.filter(it => done.has(String(it.json.reviewId)));
console.log(`Rendering ${limited.length} records (onlyCompleted=${onlyCompleted})`);

const llmOutputs = limited.map((item, idx) => {
  const rec = done.get(String(item.json.reviewId));
  const text = rec ? (rec.text || '') : '{"error":"missing checkpoint"}';
  return { json: { text }, pairedItem: { item: idx } };
});
const limitContext = limited.map(item => ({ json: item.json }));
const parsed = parseAnalysis(llmOutputs, makeDollar({ Limit: limitContext }));
const valid = parsed.filter(x => x.json.analysisStatus === 'Valid').length;
const incomplete = parsed.filter(x => x.json.analysisStatus === 'Incomplete').length;
const parseFailed = parsed.filter(x => x.json.analysisStatus === 'Parse failed').length;
const evidence = evidenceLog(parsed, makeDollar({}));
const aggregate = aggregateResults(parsed, makeDollar({}));
const bias = biasAnalysis(parsed, makeDollar({ 'Get row(s) in sheet': raw.map(j => ({ json: j })), 'Clean Reviews': cleaned, 'Remove Duplicates': deduped, 'Filter InstaHelp': filtered, 'Limit': limitContext }));

const evidenceCols = ['ReviewID', 'ReviewText', 'Source', 'Date', 'ReviewURL', 'Rating', 'Theme', 'Subtheme', 'Sentiment', 'CustomerNeed', 'Expectation', 'Trigger', 'PainPoint', 'Experience', 'RepeatBookingImpact', 'RepeatBookingReason', 'NonReturnSignal', 'ReturnBehaviour', 'Alternative', 'UnmetNeed', 'SegmentContext', 'OpportunityScore', 'EvidenceQuote', 'Confidence', 'HumanReviewFlag'];
const aggCols = ['Theme', 'Subtheme', 'Mentions', 'NegativeMentions', 'PositiveMentions', 'NeutralMentions', 'AverageSeverity', 'ThemePriorityScore', 'CustomerNeeds', 'CustomerExpectations', 'PainPoints', 'UnmetNeeds', 'ReturnBookingSignals', 'Alternatives', 'SampleQuotes', 'AverageOpportunityScore'];
const biasCols = ['TotalAnalyzedReviews', 'NegativeReviews', 'PositiveReviews', 'NeutralReviews', 'SentimentDistribution', 'BiasObservation', 'ValidationMethod'];
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'evidence_log.csv'), toCSV(evidence.map(x => x.json), evidenceCols), 'utf8');
fs.writeFileSync(path.join(outDir, 'analysis_results.csv'), toCSV(aggregate.map(x => x.json), aggCols), 'utf8');
fs.writeFileSync(path.join(outDir, 'dashboard_bias.csv'), toCSV(bias.map(x => x.json), biasCols), 'utf8');
const summary = { inputRows: raw.length, cleaned: cleaned.length, deduped: deduped.length, filtered: filtered.length, rendered: limited.length, valid, incomplete, parseFailed, aggregateGroups: aggregate.length, checkpointPath, onlyCompleted, timestamp: new Date().toISOString() };
fs.writeFileSync(path.join(outDir, 'latest_test_run_summary.json'), JSON.stringify(summary, null, 2), 'utf8');
console.log(JSON.stringify(summary, null, 2));
