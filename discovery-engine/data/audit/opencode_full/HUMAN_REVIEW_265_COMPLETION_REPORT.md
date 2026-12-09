# Human Review of 265 Incomplete Records — Completion Report

**Status: COMPLETE (secondary-review workstream).** The overall 1,480-record
individual LLM analysis objective is **not** complete: 1,110 records remain
rule-based-only.

- Date: 9 December 2026
- Reviewer method: **AI-assisted secondary evidence review** (not independent
  human research, and not a new LLM analysis)
- Inputs: `checkpoint.jsonl`, `record_level_audit.csv`,
  `research_input/N8n-testdata_ELIGIBLE_INPUT_1480_rows.csv`
- Outputs: `human_review_265_register.csv`,
  `checkpoint_human_reviewed_265.jsonl`, `human_review_265_summary.json`,
  `human_review_265_validation.json`, this report

## 1. Scope and verification of the starting position

Before any edit, the project files were checked independently:

| Item | Verified |
|---|---:|
| Eligible source reviews | 1,480 |
| Individual LLM analyses | 370 |
| — Valid at the time | 105 |
| — Incomplete / human-review flagged | 265 |
| Rule-based-only records awaiting LLM analysis | 1,110 |
| Duplicate Review IDs | 0 |

The 265 flagged records were extracted to
`human_review_265_worklist.jsonl` by replaying the existing checkpoint through
the unchanged `parse_analysis.js`. Every one of the 265 has an entry in
`human_review_265_register.csv` (265 rows, 265 unique Review IDs).

## 2. Method

The 265 records were reviewed in **11 internal batches of 25** (the final batch
held 15). No batch required user approval. For each record the reviewer compared:

1. the original review text from the source workbook;
2. the existing 20-key analysis in the checkpoint;
3. the existing theme, subtheme, sentiment and evidence quote;
4. the exact parser/audit reason that produced the Incomplete status.

Decision rules applied:

- The original Review ID and review text were never changed.
- A theme/subtheme was retained only when the source text supported it and the
  project's own taxonomy evidence pattern for that subtheme was present.
- A label was changed only to an existing taxonomy label whose evidence was
  literally present. No new labels or scoring rules were created.
- An exact, contiguous quote from the review was required, and the quote itself
  had to contain the evidence the subtheme depends on. Generic dissatisfaction
  was rejected as evidence for a specific subtheme.
- Explicit negation was respected; where the parser's negation regex produced a
  false positive (e.g. "maids do not arrive on time" is a lateness complaint,
  not a denial), the record was either re-labelled only when another supported
  label existed, or left Incomplete.
- No customer need, behaviour, segment, alternative or non-return reason was
  invented. Existing optional fields were left as they were unless corrected by
  evidence.
- Nothing was marked Valid merely to reduce the pending count.

Validation used the unchanged `parse_analysis.js` and the 20-key schema. A
decision was accepted only when the parser returned `Valid` with no parse error
or when it was explicitly retained as `Incomplete` with a recorded reason.

## 3. Results

| Decision | Count |
|---|---:|
| Resolved – Valid (no change needed) | 0 |
| Resolved – Corrected (now Valid) | **94** |
| Reviewed – Incomplete (still unresolved) | **171** |
| **Total reviewed** | **265** |

All 94 resolutions required a correction (quote, subtheme, or both), so none
qualified as "already Valid".

### Resolved records by final subtheme (94)

| Theme / Subtheme | Count |
|---|---:|
| Booking & Availability / Booking Cancellation | 17 |
| Pricing & Transparency / Unexpected Charges | 13 |
| Service Experience / Excellent Service | 13 |
| Convenience / Ease of Use | 5 |
| Service Experience / Poor Work Quality | 5 |
| Professional Quality / Unprofessional Behaviour | 5 |
| Customer Support / Poor Support Handling | 4 |
| Service Experience / Unreliable Service | 4 |
| Booking & Availability / Service Unavailability | 4 |
| Customer Support / Refund Refused | 3 |
| Other / General Experience | 2 |
| Booking & Availability / Late Arrival | 2 |
| Service Experience / Unresolved Service | 2 |
| Service Experience / Incomplete Service | 2 |
| Pricing & Transparency / Price Increase | 2 |
| Service Experience / Repeated Failure | 2 |
| Customer Support / Support Praise | 2 |
| Booking & Availability / Booking Confirmation Failure | 1 |
| Service Experience / Average Service | 1 |
| Trust & Safety / Property Damage | 1 |
| App & Technology / App Malfunction | 1 |
| Trust & Safety / Injury | 1 |
| Booking & Availability / Professional No-Show | 1 |
| Professional Quality / Rude Behaviour | 1 |

### Corrections applied

| Fields corrected | Records |
|---|---:|
| Quote only | 18 |
| Subtheme + quote | 25 |
| Theme + subtheme + quote | 38 |
| Subtheme only | 10 |
| Theme + subtheme | 3 |
| No correction (still Incomplete) | 171 |

### Remaining Incomplete records (171)

Every remaining record has a specific rationale in the register. Grouped by the
dominant reason:

| Reason | Count |
|---|---:|
| Specific issue outside the taxonomy / no evidence pattern matches | 134 |
| Free-form subtheme with no pattern-backed equivalent | 30 |
| Only generic wording matches; not direct support for a specific subtheme | 6 |
| Dominant problem unsupported; only a secondary app issue matches | 1 |

Examples of genuinely unresolved categories include minimum order values,
mandatory add-ons, rescheduling without consent, prepaid-pack expiry, missing
product features, warranty denial, language mismatch, rating pressure, and
alleged theft or unsafe product reactions. These are important findings, but the
current taxonomy/parser has no pattern-backed label for them, and creating one
would change protected rules. They are left Incomplete for human review rather
than being mislabelled.

## 4. Verification

| Check | Result |
|---|---|
| Register rows / unique Review IDs | 265 / 265 |
| Register IDs equal the 265 flagged IDs | yes |
| Duplicate or missing Review IDs | 0 |
| Reviewed quotes that are exact substrings | 94 / 94 |
| Reviewed quotes not exact | 0 |
| Resolved records with theme and subtheme | 94 / 94 |
| Unresolved records with a non-empty reason | 171 / 171 |
| Original checkpoint preserved (SHA-256 match with backup) | yes |
| `verify_protected_structures.py` | all PASS (workflow, prompt, Sheets 25/16/7, 1,480 source IDs) |
| `node workflows/tests/test_workflow_nodes.js` | 88 / 88 passed |
| `python -m unittest discover -s tests` | 42 tests OK |
| `verify_final_outputs.py` | `"failures": []` |

## 5. Integration and provenance

- Original `checkpoint.jsonl` is unchanged. It and the pre-review dashboard CSVs
  are backed up under `data/audit/backup_2026-12-09_human_review/`.
- Reviewed outputs are in `checkpoint_human_reviewed_265.jsonl`.
- The integrated dataset is `checkpoint_final.jsonl` (1,480 unique Review IDs).
- Dashboard data was rebuilt from `checkpoint_final.jsonl` and now reconciles to
  **1,309 Valid / 171 Incomplete**, 27 subtheme groups across 9 themes.
- Provenance labels are: `LLM (OpenCode)` 105, `Secondary evidence review
  (AI-assisted)` 265, `Deterministic rule-based` 1,110. Reviewed records are
  never presented as new LLM analyses.
- `Bias_Analysis` (7 columns) was regenerated from the final valid rows:
  1,309 analysed, 419 negative, 797 positive, 93 neutral/mixed.

## 6. Limitations

- This was an **AI-assisted** review against the project's existing deterministic
  evidence patterns. It is not independent human adjudication and should be
  spot-checked before publication.
- Validity still depends on the unchanged taxonomy patterns. A genuine issue
  that the taxonomy cannot express stays Incomplete by design; the 171 records
  include several serious safety and fairness allegations.
- No new LLM analysis was performed, and the 1,110 rule-based records were not
  touched.
- No live Google Sheets write occurred and the n8n workflow was not executed.

## 7. Non-claims

- The 1,480-record individual LLM analysis target is **not** achieved.
- The 265 reviewed records are **not** all Valid; 171 remain unresolved.
- The 94 resolved records are **not** new LLM analyses.
