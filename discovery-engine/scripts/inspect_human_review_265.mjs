// Inspect the 265 flagged records in batches. Read-only.
// Prints source text, current analysis, parser error, and which project-defined
// subtheme evidence patterns occur in the review text (with the exact sentence).
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const SRC = path.join(__dirname, '..', 'workflows', 'src');
const WORKLIST = path.join(ROOT, 'discovery-engine/data/audit/opencode_full/human_review_265_worklist.jsonl');

const code = fs.readFileSync(path.join(SRC, 'parse_analysis.js'), 'utf8');
const block = code.match(/const subthemeEvidencePatterns = \{([\s\S]*?)\n\};/)[1];
const patterns = new Function('return ({' + block + '})')();

const rows = fs.readFileSync(WORKLIST, 'utf8').trim().split(/\r?\n/).map((l) => JSON.parse(l));
const args = process.argv.slice(2);
const start = Number(args[0] ?? 0);
const end = Number(args[1] ?? rows.length);
const sentences = (t) => t.split(/(?<=[.!?])\s+/).filter(Boolean);

for (let i = start; i < end && i < rows.length; i++) {
  const r = rows[i];
  const text = r.reviewText;
  const hits = [];
  for (const [sub, re] of Object.entries(patterns)) {
    if (!re.test(text)) continue;
    const ss = sentences(text).filter((s) => re.test(s));
    hits.push({ sub, quote: ss[0] || text });
  }
  console.log('==================================================');
  console.log(`#${i} id=${r.reviewId} rating=${r.rating} src=${r.source}`);
  console.log(`CURRENT: ${r.theme} / ${r.subtheme} / ${r.sentiment}`);
  console.log(`QUOTE: ${JSON.stringify(r.quote)}`);
  console.log(`ERROR: ${r.parseError}`);
  console.log(`TEXT: ${text}`);
  console.log('PATTERN HITS:');
  for (const h of hits) console.log(`  - ${h.sub} :: ${JSON.stringify(h.quote)}`);
  if (!hits.length) console.log('  (no deterministic subtheme pattern matches)');
}
