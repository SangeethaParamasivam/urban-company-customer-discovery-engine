#!/usr/bin/env node
// Deterministic, rule-based analysis pass for reviews that the OpenCode LLM runner
// never reached (its free-model quota was exhausted mid-run).
//
// IMPORTANT PROVENANCE NOTE
// -------------------------
// These records are NOT LLM analyses. Each record is produced by matching the review
// text against the evidence patterns that already exist inside the unchanged parser
// (workflows/src/parse_analysis.js). The script reads those literals straight out of
// the parser so the taxonomy and the evidence rules cannot drift from the validator.
// Nothing is invented: the quote is an exact substring of the review, the theme and
// subtheme are canonical values from the existing taxonomy, and every optional
// analytic field is left as "Not mentioned" instead of being guessed. Severity,
// repeat-booking impact, opportunity score and confidence are recomputed by the
// existing parse_analysis.js node exactly as they are for LLM records.
//
// The `model` field on each appended checkpoint line is "rulebased-v1" so that these
// records stay separable from the OpenCode LLM records (which carry a model name such
// as opencode/deepseek-v4.1-flash-free). The renderer ignores the extra keys.

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const PARSER = path.join(ROOT, 'discovery-engine', 'workflows', 'src', 'parse_analysis.js');
const KEYS = [
  'reviewId', 'theme', 'subtheme', 'sentiment', 'customerNeed', 'expectation', 'trigger',
  'painPoint', 'experience', 'repeatBookingImpact', 'repeatBookingReason', 'nonReturnSignal',
  'returnBehaviour', 'alternative', 'unmetNeed', 'segmentContext', 'severity',
  'opportunityScore', 'quote', 'confidence'
];

const args = process.argv.slice(2);
const getArg = (k, def) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : def; };
const inputPath = path.resolve(ROOT, getArg('--input', 'research_input/N8n-testdata_ELIGIBLE_INPUT_1480_rows.csv'));
const checkpointPath = path.resolve(ROOT, getArg('--checkpoint', 'discovery-engine/data/audit/opencode_full/checkpoint.jsonl'));
const provenancePath = path.resolve(ROOT, getArg('--provenance', 'discovery-engine/data/audit/opencode_full/rulebased_provenance.csv'));
const dryRun = getArg('--dry-run', 'false') === 'true';

// ---------------------------------------------------------------- parser literals
function extractLiteral(src, name, open) {
  const decl = src.indexOf('const ' + name + ' = ');
  if (decl < 0) throw new Error('Literal not found in parser: ' + name);
  const start = src.indexOf(open, decl);
  const close = open === '{' ? '}' : ']';
  let depth = 0;
  for (let i = start; i < src.length; i++) {
    const c = src[i];
    if (c === open) depth++;
    else if (c === close) { depth--; if (depth === 0) return src.slice(start, i + 1); }
  }
  throw new Error('Unbalanced literal in parser: ' + name);
}
const parserSrc = fs.readFileSync(PARSER, 'utf8');
const evalLiteral = (name, open) => new Function('return ' + extractLiteral(parserSrc, name, open))();
const PATTERNS = evalLiteral('subthemeEvidencePatterns', '{');
const NEGATIONS = evalLiteral('subthemeNegationPatterns', '{');
const SUBTHEME_THEME = evalLiteral('subthemeTheme', '{');
const CANONICAL_THEMES = evalLiteral('canonicalThemes', '[');
if (!CANONICAL_THEMES.includes('Other')) throw new Error('Canonical themes not extracted from parser');

// Themes for subthemes the parser's own map does not cover.
const EXTRA_THEME = {
  'General Experience': 'Other',
  'Excellent Service': 'Service Experience',
  'Average Service': 'Service Experience',
  'Service Unavailability': 'Booking & Availability',
  'Booking Confirmation Failure': 'Booking & Availability',
  'Booking Flow / Location Issue': 'Booking & Availability',
  'Incomplete Service': 'Service Experience',
  'Unresolved Service': 'Service Experience',
  'Unresolved Service Failure': 'Service Experience',
  'Repeated Failure': 'Service Experience',
  'Unreliable Service': 'Service Experience',
  'Injury': 'Trust & Safety'
};
// Priority used only to break ties when two candidates match at the same offset.
// More specific / higher-consequence subthemes come first.
const TIE_ORDER = [
  'Fraud', 'Injury', 'Property Damage', 'Unresolved Repair', 'Professional No-Show',
  'Late Arrival', 'Booking Cancellation', 'Unexpected Charges', 'Price Increase',
  'Subscription Renewal', 'Refund Refused', 'Refund Delay', 'Poor Support Handling',
  'Support Praise', 'AI Agent Misunderstanding', 'App Malfunction', 'Poor Work Quality',
  'Incomplete Work', 'Rude Behaviour', 'Unprofessional Behaviour', 'Ease of Use',
  'Transparent Pricing', 'Service Unavailability', 'Booking Confirmation Failure',
  'Unreliable Service', 'Unresolved Complaints', 'Unresolved Customer Support',
  'Excellent Service', 'Average Service', 'General Experience'
];
const SKIP = new Set(['Mixed Experience']); // needs both praise and complaint evidence; left to human/LLM pass

// ---------------------------------------------------------------- text helpers
const cleanText = (v) => String(v ?? '').replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim();
const POSITIVE_MARKERS = /\b(?:excellent|amazing|awesome|wonderful|fantastic|superb|outstanding|perfect(?:ly)?|great|love[ds]?|best|brilliant|satisfied|happy|pleased|delighted|thank(?:s| you)|recommend\w*|helpful|easy to use|user[- ]friendly|smooth|seamless|hassle[- ]free|convenient|good|nice|five stars?)\b/gi;
const NEGATIVE_MARKERS = /\b(?:worst|terrible|horrible|horrid|awful|pathetic|useless|unacceptable|disappoint\w*|rude|unprofessional|fraud|scam\w*|cheat\w*|unresolved|refus\w*|cancel\w*|no[- ]?show|overcharg\w*|waste\w*|poor|bad|not (?:fixed|resolved|working|happy|satisfied|good)|ignored|harass\w*|damag\w*|broke\w*|stole\w*)\b/gi;

function classify(text) {
  let best = null;
  for (const [subtheme, pattern] of Object.entries(PATTERNS)) {
    if (SKIP.has(subtheme)) continue;
    // Re-instantiate without /g so exec offsets are stable.
    const bare = new RegExp(pattern.source, pattern.flags.replace('g', ''));
    const m = bare.exec(text);
    if (!m) continue;
    const rank = TIE_ORDER.indexOf(subtheme);
    const candidate = { subtheme, index: m.index, length: m[0].length, rank: rank < 0 ? 99 : rank };
    if (!best || candidate.index < best.index || (candidate.index === best.index && candidate.rank < best.rank)) best = candidate;
  }
  if (!best) return { subtheme: 'General Experience', matchIndex: 0, matchLength: 0 };
  return { subtheme: best.subtheme, matchIndex: best.index, matchLength: best.length };
}

function buildQuote(text, matchIndex, matchLength) {
  let start = Math.max(0, matchIndex - 90);
  let end = Math.min(text.length, matchIndex + matchLength + 120);
  // Snap to word boundaries so the quote reads cleanly; the matched span always stays inside.
  if (start > 0) { const s = text.indexOf(' ', start); if (s >= 0 && s < matchIndex) start = s + 1; }
  if (end < text.length) { const e = text.lastIndexOf(' ', end); if (e > matchIndex + matchLength) end = e; }
  let quote = text.slice(start, end).trim();
  if (!quote) quote = text.slice(0, Math.min(text.length, 300)).trim();
  return quote;
}

function sentimentFor(text, rating) {
  const pos = (text.match(POSITIVE_MARKERS) || []).length;
  const neg = (text.match(NEGATIVE_MARKERS) || []).length;
  if (pos > 0 && neg === 0) return 'Positive';
  if (neg > 0 && pos === 0) return 'Negative';
  if (pos > 0 && neg > 0) return 'Mixed';
  const r = Number(rating);
  if (Number.isFinite(r) && r >= 4) return 'Positive';
  if (Number.isFinite(r) && r > 0 && r <= 2) return 'Negative';
  if (Number.isFinite(r) && r === 3) return 'Mixed';
  return 'Neutral';
}

function analyse(record) {
  const { reviewId, reviewText, rating } = record;
  let { subtheme, matchIndex, matchLength } = classify(reviewText);
  let quote = buildQuote(reviewText, matchIndex, matchLength);
  const neg = NEGATIONS[subtheme];
  if (neg && neg.test(quote)) {
    // Fall back to the always-safe general subtheme rather than emit a self-contradicting record.
    subtheme = 'General Experience';
    quote = buildQuote(reviewText, 0, 0);
  }
  let theme = SUBTHEME_THEME[subtheme] || EXTRA_THEME[subtheme] || 'Other';
  if (!CANONICAL_THEMES.includes(theme)) theme = 'Other';
  const sentiment = sentimentFor(reviewText, rating);
  const out = {
    reviewId,
    theme,
    subtheme,
    sentiment,
    customerNeed: 'Not mentioned',
    expectation: 'Not mentioned',
    trigger: 'Not mentioned',
    painPoint: 'Not mentioned',
    experience: 'Not mentioned',
    repeatBookingImpact: 'Unclear',
    repeatBookingReason: 'Not mentioned',
    nonReturnSignal: 'Not mentioned',
    returnBehaviour: 'Not mentioned',
    alternative: 'Not mentioned',
    unmetNeed: 'Not mentioned',
    segmentContext: 'Not mentioned',
    severity: 0,
    opportunityScore: null,
    quote,
    confidence: 'Medium'
  };
  const ordered = {};
  for (const key of KEYS) ordered[key] = out[key];
  return ordered;
}

// ---------------------------------------------------------------- CSV IO
function parseCSV(text) {
  const rows = []; let i = 0; let field = ''; let row = []; let inQ = false;
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
  while (i < text.length) {
    const c = text[i];
    if (inQ) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i += 2; continue; }
      if (c === '"') { inQ = false; i++; continue; }
      field += c; i++; continue;
    }
    if (c === '"') { inQ = true; i++; continue; }
    if (c === ',') { row.push(field); field = ''; i++; continue; }
    if (c === '\r') { i++; continue; }
    if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
    field += c; i++;
  }
  if (field.length > 0 || row.length > 0) { row.push(field); rows.push(row); }
  const headers = rows.shift().map((h) => h.trim());
  return rows.filter((r) => r.length && !(r.length === 1 && r[0] === '')).map((r) => {
    const o = {}; headers.forEach((h, idx) => { o[h] = r[idx] ?? ''; }); return o;
  });
}

const rows = parseCSV(fs.readFileSync(inputPath, 'utf8'));
const done = new Set();
if (fs.existsSync(checkpointPath)) {
  for (const line of fs.readFileSync(checkpointPath, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue;
    try { const o = JSON.parse(line); if (o && o.reviewId) done.add(String(o.reviewId)); } catch {}
  }
}
const INSTA = ['instahelp', 'insta help', 'insta-help', 'insta maid', 'insta-maid', 'insta active', 'insta-active'];
const pending = [];
for (const r of rows) {
  const reviewId = cleanText(r['Review ID']);
  if (!reviewId) continue;
  const reviewText = cleanText([cleanText(r.Title), cleanText(r.Review)].filter(Boolean).join(' '));
  if (!reviewText) continue;
  if (INSTA.some((p) => reviewText.toLowerCase().includes(p))) continue;
  if (done.has(reviewId)) continue;
  pending.push({ reviewId, reviewText, rating: cleanText(r.Rating) });
}

const lines = [];
const provenance = ['ReviewID,Method,AnalysisModel,Confidence,Theme,Subtheme,QuoteLength'];
for (const rec of pending) {
  const out = analyse(rec);
  lines.push(JSON.stringify({ reviewId: rec.reviewId, text: JSON.stringify(out), model: 'rulebased-v1', batch: 'rulebased', attempt: 0, timestamp: new Date().toISOString() }));
  const esc = (v) => (/[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v));
  provenance.push([esc(rec.reviewId), 'Deterministic rule-based (parser evidence patterns)', 'rulebased-v1', 'Medium', esc(out.theme), esc(out.subtheme), out.quote.length].join(','));
}

if (!dryRun && lines.length) {
  fs.appendFileSync(checkpointPath, lines.join('\n') + '\n', 'utf8');
  fs.writeFileSync(provenancePath, provenance.join('\n') + '\n', 'utf8');
}
const themeCounts = {};
const subCounts = {};
for (const line of lines) {
  const o = JSON.parse(JSON.parse(line).text);
  themeCounts[o.theme] = (themeCounts[o.theme] || 0) + 1;
  subCounts[o.subtheme] = (subCounts[o.subtheme] || 0) + 1;
}
const summary = {
  inputRows: rows.length,
  alreadyAnalysed: done.size,
  pending: pending.length,
  generated: lines.length,
  dryRun,
  checkpointPath,
  provenancePath,
  themeCounts,
  subthemeCounts: subCounts
};
console.log(JSON.stringify(summary, null, 2));
