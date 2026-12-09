// Builds the worklist for the 265 Incomplete LLM records.
// Read-only: parses the existing checkpoint through the unchanged parser and
// pairs each flagged record with its original source text.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const SRC = path.join(__dirname, '..', 'workflows', 'src');
const CHECKPOINT = path.join(ROOT, 'discovery-engine/data/audit/opencode_full/checkpoint.jsonl');
const INPUT = path.join(ROOT, 'research_input/N8n-testdata_ELIGIBLE_INPUT_1480_rows.csv');
const OUT = path.join(ROOT, 'discovery-engine/data/audit/opencode_full/human_review_265_worklist.jsonl');

const read = (p) => fs.readFileSync(p, 'utf8');
const loadCode = (name) => new Function('items', '$', 'const $input = {all:()=>items};\n' + read(path.join(SRC, name)));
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
  const headers = rows.shift().map((h) => h.trim());
  return rows.filter((r) => r.length && !(r.length === 1 && r[0] === '')).map((r) => {
    const obj = {}; headers.forEach((h, idx) => { obj[h] = r[idx] ?? ''; }); return obj;
  });
}

const raw = parseCSV(read(INPUT));
const cleaned = cleanReviews(raw.map((j) => ({ json: j })), () => ({ all: () => [] }));
const insta = ['instahelp', 'insta help', 'insta-help', 'insta maid', 'insta-maid', 'insta active', 'insta-active'];
const seen = new Set(); const eligible = [];
for (const item of cleaned) {
  const id = String(item.json.reviewId ?? '').trim();
  if (!id || seen.has(id)) continue;
  if (insta.some((p) => String(item.json.reviewText || '').toLowerCase().includes(p))) continue;
  seen.add(id); eligible.push(item);
}

const records = new Map();
for (const line of read(CHECKPOINT).split(/\r?\n/).filter(Boolean)) {
  const obj = JSON.parse(line);
  records.set(String(obj.reviewId), obj);
}

const limited = eligible.filter((item) => records.has(String(item.json.reviewId)));
const llmOutputs = limited.map((item, idx) => {
  const rec = records.get(String(item.json.reviewId));
  return { json: { text: rec.text }, pairedItem: { item: idx } };
});
const context = limited.map((item) => ({ json: item.json }));
const parsed = parseAnalysis(llmOutputs, (name) => ({ all: () => name === 'Limit' ? context : [] }));

const out = [];
parsed.forEach((p, idx) => {
  const j = p.json;
  const rec = records.get(String(j.reviewId));
  if (rec.model === 'rulebased-v1') return;
  if (j.analysisStatus !== 'Incomplete') return;
  let model;
  try { model = JSON.parse(rec.text); } catch { model = {}; }
  out.push({
    reviewId: j.reviewId,
    source: j.source,
    rating: j.rating,
    date: j.date,
    reviewText: j.reviewText,
    model,
    theme: j.theme,
    subtheme: j.subtheme,
    sentiment: j.sentiment,
    quote: j.quote,
    confidence: j.confidence,
    parseError: j.parseError,
    auditWarnings: j.auditWarnings,
    curatorModel: rec.model
  });
});

fs.writeFileSync(OUT, out.map((r) => JSON.stringify(r)).join('\n') + '\n', 'utf8');
const byReason = {};
for (const r of out) {
  const key = String(r.parseError).split(';').map((s) => s.trim().split(':')[0].replace(/"[^"]*"/g, '"X"')).join(' | ');
  byReason[key] = (byReason[key] || 0) + 1;
}
console.log(JSON.stringify({ flagged: out.length, byReason }, null, 2));
