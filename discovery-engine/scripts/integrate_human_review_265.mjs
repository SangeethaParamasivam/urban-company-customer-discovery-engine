// Integrates the 265 reviewed records into a new final checkpoint.
// The original checkpoint.jsonl is never modified.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const AUDIT = path.join(ROOT, 'discovery-engine/data/audit/opencode_full');
const ORIGINAL = path.join(AUDIT, 'checkpoint.jsonl');
const REVIEWED = path.join(AUDIT, 'checkpoint_human_reviewed_265.jsonl');
const OUT = path.join(AUDIT, 'checkpoint_final.jsonl');

const read = (p) => fs.readFileSync(p, 'utf8');

const reviewed = new Map();
for (const line of read(REVIEWED).split(/\r?\n/).filter(Boolean)) {
  const r = JSON.parse(line);
  reviewed.set(String(r.reviewId), r);
}

const originals = read(ORIGINAL).split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l));
const out = originals.map((o) => {
  const r = reviewed.get(String(o.reviewId));
  if (!r) return o;
  return {
    reviewId: o.reviewId,
    text: r.text,
    model: 'human-review-ai-assisted',
    curatorModel: r.curatorModel || o.model || '',
    decision: r.decision,
    validatedStatus: r.validatedStatus,
    rationale: r.rationale,
    timestamp: r.timestamp
  };
});

fs.writeFileSync(OUT, out.map((o) => JSON.stringify(o)).join('\n') + '\n', 'utf8');
const ids = out.map((o) => String(o.reviewId));
const counts = {};
for (const o of out) counts[o.model] = (counts[o.model] || 0) + 1;
console.log(JSON.stringify({
  records: out.length,
  uniqueIds: new Set(ids).size,
  duplicateIds: ids.length - new Set(ids).size,
  reviewedReplaced: reviewed.size,
  modelCounts: counts
}, null, 2));
