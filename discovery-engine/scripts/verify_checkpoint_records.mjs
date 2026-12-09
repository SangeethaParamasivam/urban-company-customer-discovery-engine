import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const WF = path.resolve(__dirname, '..');
const SRC = path.join(__dirname, '..', 'workflows', 'src');

function read(p) { return fs.readFileSync(p, 'utf8'); }
function loadCode(name) {
  const code = read(path.join(SRC, name));
  return new Function('items', '$', 'const $input = {all:()=>items};\n' + code);
}
const cleanReviews = loadCode('clean_reviews.js');
const parseAnalysis = loadCode('parse_analysis.js');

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

const args = process.argv.slice(2);
const getArg = (k, def) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : def; };
const input = path.resolve(ROOT, getArg('--input', 'research_input/N8n-testdata_ELIGIBLE_INPUT_1480_rows.csv'));
// Default verifies the final integrated checkpoint (1,480 unique IDs).
// The original pre-secondary-review checkpoint can still be audited explicitly:
//   node scripts/verify_checkpoint_records.mjs --checkpoint discovery-engine/data/audit/opencode_full/checkpoint.jsonl
const checkpointPath = path.resolve(ROOT, getArg('--checkpoint', 'discovery-engine/data/audit/opencode_full/checkpoint_final.jsonl'));
const outCsv = path.resolve(ROOT, getArg('--out', 'discovery-engine/data/audit/opencode_full/record_level_audit_final.csv'));

const raw = parseCSV(read(input));
const cleaned = cleanReviews(raw.map(j => ({ json: j })), () => ({ all: () => [] }));
const insta = ['instahelp', 'insta help', 'insta-help', 'insta maid', 'insta-maid', 'insta active', 'insta-active'];
const seen = new Set(); const eligible = [];
for (const item of cleaned) {
  const id = String(item.json.reviewId ?? '').trim();
  if (!id || seen.has(id)) continue;
  if (insta.some(p => String(item.json.reviewText || '').toLowerCase().includes(p))) continue;
  seen.add(id); eligible.push(item);
}

const records = new Map();
const dupIds = [];
for (const line of read(checkpointPath).split(/\r?\n/).filter(Boolean)) {
  try {
    const obj = JSON.parse(line);
    const id = String(obj.reviewId ?? '');
    if (!id) continue;
    if (records.has(id)) dupIds.push(id); else records.set(id, obj);
  } catch { /* ignore malformed line */ }
}

const limited = eligible.filter(item => records.has(String(item.json.reviewId)));
const llmOutputs = limited.map((item, idx) => {
  const rec = records.get(String(item.json.reviewId));
  return { json: { text: rec.text || '{"error":"missing checkpoint"}' }, pairedItem: { item: idx } };
});
const limitContext = limited.map(item => ({ json: item.json }));
const parsed = parseAnalysis(llmOutputs, (name) => ({ all: () => name === 'Limit' ? limitContext : [] }));

const methodOf = (rec) => {
  if (!rec) return 'none';
  if (rec.model && String(rec.model).startsWith('human-review')) return 'secondary_review';
  if (rec.source === 'llm' || (rec.model && rec.model !== 'rulebased-v1')) return 'llm';
  return 'rulebased';
};

const rows = parsed.map((p, idx) => {
  const j = p.json;
  const rec = records.get(String(j.reviewId));
  return {
    ReviewID: j.reviewId,
    Source: j.source,
    AnalysisMethod: methodOf(rec),
    Model: rec ? (rec.model || '') : '',
    AnalysisStatus: j.analysisStatus,
    PairingStatus: j.pairingStatus,
    Confidence: j.confidence,
    Theme: j.theme,
    Subtheme: j.subtheme,
    Sentiment: j.sentiment,
    Quote: j.quote,
    QuoteExact: j.quote !== 'Not mentioned' && String(j.reviewText || '').includes(String(j.quote || '')),
    HumanReviewFlag: j.humanReviewFlag,
    ParseError: j.parseError,
    AuditWarnings: j.auditWarnings
  };
});
for (const item of eligible) {
  const id = String(item.json.reviewId);
  if (records.has(id)) continue;
  rows.push({ ReviewID: id, Source: item.json.source, AnalysisMethod: 'not_attempted', Model: '',
    AnalysisStatus: 'Pending LLM analysis', PairingStatus: '', Confidence: '', Theme: '', Subtheme: '',
    Sentiment: '', Quote: '', QuoteExact: false, HumanReviewFlag: 'Pending', ParseError: '',
    AuditWarnings: '' });
}
const order = new Map(eligible.map((it, i) => [String(it.json.reviewId), i]));
rows.sort((a, b) => order.get(a.ReviewID) - order.get(b.ReviewID));

const cols = ['ReviewID', 'Source', 'AnalysisMethod', 'Model', 'AnalysisStatus', 'PairingStatus', 'Confidence',
  'Theme', 'Subtheme', 'Sentiment', 'Quote', 'QuoteExact', 'HumanReviewFlag', 'ParseError', 'AuditWarnings'];
fs.writeFileSync(outCsv, toCSV(rows, cols), 'utf8');

const count = (pred) => rows.filter(pred).length;
const missingRecords = eligible.filter(item => !records.has(String(item.json.reviewId))).length;
const eligibleIds = new Set(eligible.map(item => String(item.json.reviewId)));
const extraRecords = [...records.keys()].filter(id => !eligibleIds.has(id)).length;
const summary = {
  checkpoint: path.relative(ROOT, checkpointPath).split(path.sep).join('/'),
  eligibleInputRows: eligible.length,
  totalRecords: rows.length,
  checkpointRecords: records.size,
  uniqueIds: records.size - new Set(dupIds).size,
  duplicateCheckpointIds: [...new Set(dupIds)],
  missingRecords,
  extraRecords,
  // Original individual LLM analyses = untouched LLM records + the 265 that were
  // later re-examined by the AI-assisted secondary review (a subset of the LLM set,
  // not 265 extra analyses).
  originalLlmAnalyses: count(r => r.AnalysisMethod === 'llm') + count(r => r.AnalysisMethod === 'secondary_review'),
  llmRecords: count(r => r.AnalysisMethod === 'llm'),
  rulebasedRecords: count(r => r.AnalysisMethod === 'rulebased'),
  secondaryReviewRecords: count(r => r.AnalysisMethod === 'secondary_review'),
  notAttemptedRecords: count(r => r.AnalysisMethod === 'not_attempted'),
  llmValid: count(r => r.AnalysisMethod === 'llm' && r.AnalysisStatus === 'Valid'),
  llmIncomplete: count(r => r.AnalysisMethod === 'llm' && r.AnalysisStatus === 'Incomplete'),
  llmParseFailed: count(r => r.AnalysisMethod === 'llm' && r.AnalysisStatus === 'Parse failed'),
  llmQuoteExact: count(r => r.AnalysisMethod === 'llm' && r.QuoteExact),
  rulebasedOnlyPendingLlm: count(r => r.AnalysisMethod === 'rulebased'),
  humanReviewFlagged: count(r => Boolean(r.HumanReviewFlag) && String(r.HumanReviewFlag).startsWith('Review')),
  modelBreakdown: {},
  timestamp: new Date().toISOString()
};
for (const r of rows) {
  if (!r.Model) continue;
  summary.modelBreakdown[r.Model] = (summary.modelBreakdown[r.Model] || 0) + 1;
}
fs.writeFileSync(path.resolve(ROOT, 'discovery-engine/data/audit/opencode_full/record_level_audit_summary.json'), JSON.stringify(summary, null, 2), 'utf8');
console.log(JSON.stringify(summary, null, 2));
