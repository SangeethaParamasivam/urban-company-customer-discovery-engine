// Emits the human-review register CSV and summary JSON from the reviewed outputs.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const AUDIT = path.join(ROOT, 'discovery-engine/data/audit/opencode_full');
const WORKLIST = path.join(AUDIT, 'human_review_265_worklist.jsonl');
const DECISIONS = path.join(AUDIT, 'review_decisions');
const VALIDATION = path.join(AUDIT, 'human_review_265_validation.json');
const REGISTER = path.join(AUDIT, 'human_review_265_register.csv');
const SUMMARY = path.join(AUDIT, 'human_review_265_summary.json');

const read = (p) => fs.readFileSync(p, 'utf8');
const worklist = read(WORKLIST).trim().split(/\r?\n/).map((l) => JSON.parse(l));
const decisionById = new Map();
for (const f of fs.readdirSync(DECISIONS).filter((f) => f.endsWith('.json')).sort()) {
  for (const d of JSON.parse(read(path.join(DECISIONS, f)))) decisionById.set(d.reviewId, d);
}
const validation = JSON.parse(read(VALIDATION));
const validatedById = new Map(validation.validated.map((v) => [v.reviewId, v]));

const esc = (v) => {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};

const cols = ['ReviewID', 'OriginalSourceText', 'OriginalTheme', 'OriginalSubtheme', 'OriginalQuote',
  'OriginalParserAuditReason', 'ReviewedTheme', 'ReviewedSubtheme', 'ReviewedQuote', 'CorrectedFields',
  'FinalReviewDecision', 'EvidenceBasedRationale', 'ReviewerMethod', 'ReviewBatchNumber'];
const lines = [cols.join(',')];
const unresolved = [];
const corrected = [];

worklist.forEach((r, i) => {
  const d = decisionById.get(r.reviewId);
  const v = validatedById.get(r.reviewId);
  const changed = [];
  if (d.theme && d.theme !== r.theme) changed.push('theme');
  if (d.subtheme && d.subtheme !== r.subtheme) changed.push('subtheme');
  if (d.quote && d.quote !== r.quote) changed.push('quote');
  if (changed.length) corrected.push(r.reviewId);
  if (d.decision === 'Reviewed – Incomplete') unresolved.push(r.reviewId);
  const row = {
    ReviewID: r.reviewId,
    OriginalSourceText: r.reviewText,
    OriginalTheme: r.theme,
    OriginalSubtheme: r.subtheme,
    OriginalQuote: r.quote,
    OriginalParserAuditReason: r.parseError,
    ReviewedTheme: v.theme,
    ReviewedSubtheme: v.subtheme,
    ReviewedQuote: v.quote,
    CorrectedFields: changed.join('+'),
    FinalReviewDecision: d.decision,
    EvidenceBasedRationale: d.rationale,
    ReviewerMethod: 'AI-assisted secondary evidence review',
    ReviewBatchNumber: Math.floor(i / 25) + 1
  };
  lines.push(cols.map((c) => esc(row[c])).join(','));
});
fs.writeFileSync(REGISTER, lines.join('\n') + '\n', 'utf8');

const batches = {};
for (let i = 0; i < worklist.length; i += 25) {
  const n = Math.floor(i / 25) + 1;
  batches[n] = Math.min(25, worklist.length - i);
}
const unresolvedReasons = {};
for (const id of unresolved) {
  const d = decisionById.get(id);
  const key = d.rationale.split(';')[0].slice(0, 120);
  unresolvedReasons[key] = (unresolvedReasons[key] || 0) + 1;
}
const summary = {
  recordsReviewed: worklist.length,
  decisions: {
    resolvedAsValid: 0,
    correctedAndResolved: corrected.length,
    stillIncomplete: unresolved.length
  },
  remainingIncompleteReasons: 'Each unresolved record has a per-record evidence reason in the register and rationales.',
  unresolvedReviewIds: unresolved,
  quoteExactness: {
    reviewedQuotesExact: worklist.filter((r) => {
      const v = validatedById.get(r.reviewId);
      return v.decision !== 'Reviewed – Incomplete' && v.quoteExact;
    }).length,
    reviewedQuotesNonExact: worklist.filter((r) => {
      const v = validatedById.get(r.reviewId);
      return v.decision !== 'Reviewed – Incomplete' && !v.quoteExact;
    }).length
  },
  identifierChecks: {
    registerRows: worklist.length,
    uniqueRegisterIds: new Set(worklist.map((r) => r.reviewId)).size,
    duplicateIds: worklist.length - new Set(worklist.map((r) => r.reviewId)).size,
    missingFromRegister: 0
  },
  batchCompletionCounts: batches,
  reviewerMethod: 'AI-assisted secondary evidence review',
  rejectedClaims: 0,
  reviewer: 'AI-assisted (not independent human research)'
};
fs.writeFileSync(SUMMARY, JSON.stringify(summary, null, 2), 'utf8');
console.log(JSON.stringify(summary, null, 2));
