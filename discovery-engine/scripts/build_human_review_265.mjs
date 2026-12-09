// Applies the human-review decisions to the 265 flagged records, validates every
// result through the unchanged parser, and writes the reviewed checkpoint.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const SRC = path.join(__dirname, '..', 'workflows', 'src');
const AUDIT = path.join(ROOT, 'discovery-engine/data/audit/opencode_full');
const WORKLIST = path.join(AUDIT, 'human_review_265_worklist.jsonl');
const DECISIONS = path.join(AUDIT, 'review_decisions');
const OUT_JSONL = path.join(AUDIT, 'checkpoint_human_reviewed_265.jsonl');
const OUT_VALIDATION = path.join(AUDIT, 'human_review_265_validation.json');
const ORIGINAL = path.join(AUDIT, 'checkpoint.jsonl');

const read = (p) => fs.readFileSync(p, 'utf8');
const loadCode = (name) => new Function('items', '$', 'const $input = {all:()=>items};\n' + read(path.join(SRC, name)));
const parseAnalysis = loadCode('parse_analysis.js');

const worklist = read(WORKLIST).trim().split(/\r?\n/).map((l) => JSON.parse(l));
const decisionById = new Map();
for (const f of fs.readdirSync(DECISIONS).filter((f) => f.endsWith('.json')).sort()) {
  for (const d of JSON.parse(read(path.join(DECISIONS, f)))) decisionById.set(d.reviewId, d);
}

const original = new Map();
for (const line of read(ORIGINAL).split(/\r?\n/).filter(Boolean)) {
  const o = JSON.parse(line);
  original.set(String(o.reviewId), o);
}

const prepared = worklist.map((r) => {
  const d = decisionById.get(r.reviewId);
  const model = { ...r.model };
  if (d && d.theme) model.theme = d.theme;
  if (d && d.subtheme) model.subtheme = d.subtheme;
  if (d && d.quote) model.quote = d.quote;
  model.reviewId = r.reviewId;
  // Keep the 20-key order from the original model object.
  return { record: r, decision: d, analysis: model };
});

const outputs = prepared.map((p, idx) => ({ json: { text: JSON.stringify(p.analysis) }, pairedItem: { item: idx } }));
const context = prepared.map((p) => ({ json: { reviewId: p.record.reviewId, reviewText: p.record.reviewText, source: p.record.source, date: p.record.date, rating: p.record.rating } }));
const parsed = parseAnalysis(outputs, (name) => ({ all: () => name === 'Limit' ? context : [] }));

const validated = prepared.map((p, idx) => {
  const j = parsed[idx].json;
  return {
    reviewId: p.record.reviewId,
    decision: p.decision ? p.decision.decision : 'NOT REVIEWED',
    theme: j.theme,
    subtheme: j.subtheme,
    sentiment: j.sentiment,
    quote: j.quote,
    analysisStatus: j.analysisStatus,
    confidence: j.confidence,
    parseError: j.parseError,
    rationale: p.decision ? p.decision.rationale : '',
    quoteExact: j.quote !== 'Not mentioned' && String(j.reviewText || '').includes(String(j.quote || '')),
    analysis: p.analysis
  };
});

const tally = {};
for (const v of validated) {
  const k = `${v.decision} => ${v.analysisStatus}`;
  tally[k] = (tally[k] || 0) + 1;
}
const problems = validated.filter((v) => v.decision !== 'NOT REVIEWED' && v.decision !== 'Reviewed – Incomplete' && v.analysisStatus !== 'Valid');
const missingDecisions = validated.filter((v) => v.decision === 'NOT REVIEWED');
const quoteProblems = validated.filter((v) => v.decision !== 'Reviewed – Incomplete' && v.decision !== 'NOT REVIEWED' && !v.quoteExact);

console.log(JSON.stringify({ reviewed: decisionById.size, tally, missingDecisions: missingDecisions.length, unresolvedButClaimedValid: problems.length, quoteProblems: quoteProblems.length }, null, 2));
if (problems.length) for (const p of problems) console.log('PROBLEM', p.reviewId, p.decision, p.analysisStatus, p.parseError);
if (quoteProblems.length) for (const p of quoteProblems) console.log('QUOTE', p.reviewId, JSON.stringify(p.quote));

if (process.argv.includes('--write')) {
  const lines = validated.map((v) => JSON.stringify({
    reviewId: v.reviewId,
    text: JSON.stringify(v.analysis),
    model: 'human-review-ai-assisted',
    curatorModel: original.get(v.reviewId)?.model || '',
    decision: v.decision,
    validatedStatus: v.analysisStatus,
    rationale: v.rationale,
    timestamp: new Date().toISOString()
  }));
  fs.writeFileSync(OUT_JSONL, lines.join('\n') + '\n', 'utf8');
  fs.writeFileSync(OUT_VALIDATION, JSON.stringify({ tally, validated: validated.map(({ analysis, ...rest }) => rest) }, null, 2), 'utf8');
  console.log('WROTE', OUT_JSONL, OUT_VALIDATION);
}
