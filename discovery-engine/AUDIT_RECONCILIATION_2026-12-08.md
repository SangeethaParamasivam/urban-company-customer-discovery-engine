# Part 1 Audit and Reconciliation — 8 December 2026

> **Follow-up (9 December 2026):** the 265 LLM records flagged Incomplete were
> re-examined in an **AI-assisted secondary evidence review**. All 265 were
> reviewed; **94 were resolved** with corrected, exact quotes inside the existing
> taxonomy, and **171 remain Incomplete** with a per-record reason. The
> integrated checkpoint now reconciles to **1,309 Valid / 171 Incomplete** over
> 1,480 records, with **27 subtheme groups across 9 themes**. This secondary
> review is not a new LLM analysis. The remaining 1,110 rule-based records are
> unchanged and still await individual LLM analysis. See
> `HUMAN_REVIEW_265_COMPLETION_REPORT.md` and the dated follow-up in
> `LLM_COMPLETION_BLOCKER_2026-12-08.md`.

This report is generated from the actual files in this repository
(`discovery-engine/dashboard/data/public/*.csv`,
`discovery-engine/data/audit/opencode_full/checkpoint.jsonl`,
`research_input/N8n-testdata_ELIGIBLE_INPUT_1480_rows.csv`).
It can be reproduced with:

```bash
cd discovery-engine/scripts
python build_dashboard_data.py
python build_analysis_provenance.py
python verify_final_outputs.py
```

`verify_final_outputs.py` returns exit code 0 only when every reconciliation check
below passes, and writes
`discovery-engine/data/audit/opencode_full/final_verification_summary.json`.

## 1. Record funnel

| Stage | Count |
|---|---:|
| Raw workbook rows (offline audit, 6 Dec 2026) | 1,611 |
| Excluded: earnings/investor calls | 2 |
| Excluded: InstaHelp / Insta Maid / Insta Active (quick service) | 129 |
| **Eligible customer-feedback reviews (input to analysis)** | **1,480** |
| Duplicate Review IDs after ID extraction | 0 |
| **Reviews processed by the Discovery Engine** | **1,480** |
| — original individual LLM analyses (OpenCode runner, before quota exhaustion) | 370 |
| — of those, secondary evidence review of the 265 flagged Incomplete records | 265 |
| — corrected to Valid by that secondary review | 94 |
| — still Incomplete after the secondary review | 171 |
| — documented deterministic rule-based pass (no individual LLM analysis) | 1,110 |
| Evidence_Log rows written | 1,480 |
| Valid (passed the unchanged Parse Analysis rules) | 1,309 |
| Incomplete (retained for audit, excluded from aggregates) | 171 |
| Excluded (earnings-call / quick-service records in Evidence_Log) | 0 |
| Records carrying a HumanReviewFlag | 171 |
| Records that failed to parse | 0 |

The 265 secondary-reviewed records are a **subset of the 370 original LLM
analyses**, not 265 additional LLM analyses. That review was **AI-assisted
against deterministic evidence patterns** (exact review substrings inside the
unchanged taxonomy), not independent human adjudication. All 171 remaining
Incomplete records are LLM-origin records re-examined in that 265-record
review; every rule-based record passed the unchanged validation rules.
Validation rules were **not** modified, relaxed or bypassed for this run. Of the
265 reviewed records, 94 became Valid and 171 stayed Incomplete with a
documented evidence reason.

The 1,110 rule-based-only records have **not** received an individual LLM
analysis and are pending one: the 1,480 figure counts reviews processed by the
engine, not 1,480 individual LLM calls.

## 2. Analysis provenance

The OpenCode free-model quota was exhausted after 370 records. The remaining
1,110 records were classified by
`discovery-engine/scripts/rule_based_analysis.mjs`, which reads the evidence
patterns and taxonomy **verbatim out of the unchanged parser**
(`workflows/src/parse_analysis.js`) and applies them to the review text.
Provenance totals in the final checkpoint
(`data/audit/opencode_full/checkpoint_final.jsonl`, 1,480 unique Review IDs):

| Provenance (`AnalysisModel`) | Records |
|---|---:|
| `opencode/deepseek-v4.1-flash-free` | 72 |
| `opencode/iceman-free` | 30 |
| `opencode/hy4-flash-free` | 2 |
| `opencode/big-pickle` | 1 |
| `human-review-ai-assisted` | 265 |
| `rulebased-v1` | 1,110 |
| **Total** | **1,480** |

The four OpenCode models sum to the 370 original individual LLM analyses; the
265 secondary reviews are counted separately and are never represented as new
LLM analyses. Reproduce this table with `node scripts/verify_checkpoint_records.mjs`
(no arguments; it now defaults to `checkpoint_final.jsonl`).

Per-review provenance is in `dashboard/data/public/dashboard_provenance.csv`
(`ReviewID, AnalysisModel, AnalysisMethod`); the dashboard reads that file and
labels every record as *LLM (OpenCode)*, *Secondary evidence review
(AI-assisted)*, or *Deterministic rule-based*. The 265 reviewed records are
never represented as new LLM analyses.

What the rule-based pass does and does not do:

* It assigns the canonical theme/subtheme whose evidence pattern matches the
  review first, and it copies that matching sentence as the `EvidenceQuote`
  (an exact substring of the review).
* Sentiment is taken from the review's own positive/negative markers, falling
  back to the store rating when the text carries neither.
* All optional analytic fields (need, expectation, trigger, pain point,
  experience, unmet need, alternative, segment context) are set to
  `Not mentioned`; nothing is inferred.
* Severity, repeat-booking impact, opportunity score and confidence are
  recomputed by the existing parser exactly as for LLM records.
* It cannot detect a theme that has no evidence pattern in the taxonomy. Those
  reviews are labelled `Other / General Experience` (945 of 1,110). These are
  honest "no specific taxonomy evidence found" labels, not fabricated themes —
  most are very short generic comments (median review length is 87 characters).

Consequence: the `Other / General Experience` bucket dominates the valid
aggregate (947 of 1,309). It should be read as "no specific, evidence-supported
theme" rather than as a discovered theme. Re-analysing those records with an LLM
(prompt and contract unchanged) is the obvious next step.

## 3. Schema preservation

| Output | Columns | Status |
|---|---|---|
| `Evidence_Log` (`evidence_log.csv`) | 25, names and order unchanged | verified |
| `Analysis_Results` (`analysis_results.csv`) | 16, names and order unchanged | verified |
| `Bias_Analysis` (`bias_analysis.csv`) | 7, names and order unchanged | verified |

The 20-key AI analysis contract (`reviewId` + 19 fields, exact key order) is
unchanged: `run_opencode_analysis.py` only accepts records whose keys match, and
the rule-based pass emits the same 20 keys in the same order.

The n8n workflow JSON, node IDs/names, connections, credentials, tab names and
header mappings were not modified.

## 4. Integrity checks (all passing)

| Check | Result |
|---|---|
| Eligible input rows | 1,480 |
| Unique Review IDs in Evidence_Log | 1,480 |
| Duplicate Review IDs | 0 |
| Eligible IDs missing from Evidence_Log | 0 |
| Review IDs in Evidence_Log that are not eligible input | 0 |
| Review text altered vs input | 0 |
| EvidenceQuote values that are not exact substrings of ReviewText | 0 |
| EvidenceQuote empty / `Not mentioned` | 133 (all Incomplete LLM records) |
| Checkpoint records / duplicate reviewIds | 1,480 / 0 (10 duplicates resolved — see §4a) |
| `Analysis_Results` Mentions total vs Valid rows | 1,309 = 1,309 |
| `Bias_Analysis` TotalAnalyzedReviews vs Valid rows | 1,309 = 1,309 |

## 4a. Duplicate Review ID resolution

A leftover OpenCode runner process (batch size 5, models `iceman-free` and
`deepseek-v4.1-flash-free`) was still alive after the checkpoint recovery and
appended 10 late LLM records for Review IDs that the rule-based pass had already
classified. The process was stopped, the checkpoint was checked for stability,
and each duplicated Review ID was resolved with the unchanged validation rules:

* Every late LLM record parsed as **Incomplete** (free-form subtheme, or a quote
  that does not itself support the assigned subtheme).
* Every rule-based twin parsed as **Valid**.
* Authority rule: a Valid record outranks an Incomplete record; on a tie the LLM
  record wins because it is the primary method with richer analytic fields.

All 10 duplicates therefore kept the Valid rule-based record. The 10 superseded
LLM records are archived verbatim — not deleted — in
`data/audit/opencode_full/checkpoint_superseded_duplicates_2026-12-08.jsonl`, and
every decision is recorded in
`data/audit/opencode_full/duplicate_resolution_log.csv`
(`ReviewID, KeptModel, KeptStatus, ArchivedModel, ArchivedStatus`).

Original checkpoint: 1,480 lines, 1,480 unique Review IDs — 1,110 rule-based and
370 LLM records. It is preserved byte-for-byte at
`data/audit/opencode_full/checkpoint.jsonl` and in
`data/audit/backup_2026-12-09_human_review/`. The integrated output is
`checkpoint_final.jsonl` (1,480 unique IDs): 1,110 rule-based, 105 untouched LLM
records, and 265 secondary-reviewed records.

## 5. Theme and subtheme totals (Valid only)

9 themes, 27 subtheme groups, 1,309 mentions.

| Theme | Subtheme | Mentions | Negative | Positive | Avg severity |
|---|---|---:|---:|---:|---:|
| Other | General Experience | 947 | 219 | 664 | 0.52 |
| Service Experience | Excellent Service | 112 | 0 | 110 | 0.02 |
| Booking & Availability | Booking Cancellation | 71 | 66 | 0 | 2.80 |
| Service Experience | Poor Work Quality | 34 | 27 | 1 | 2.88 |
| Pricing & Transparency | Unexpected Charges | 19 | 14 | 0 | 2.00 |
| Booking & Availability | Professional No-Show | 17 | 17 | 0 | 2.59 |
| Convenience | Ease of Use | 15 | 0 | 15 | 0.00 |
| Trust & Safety | Fraud | 13 | 11 | 0 | 1.92 |
| Pricing & Transparency | Price Increase | 9 | 6 | 2 | 0.89 |
| Booking & Availability | Service Unavailability | 8 | 7 | 0 | 2.12 |
| Professional Quality | Rude Behaviour | 7 | 6 | 0 | 3.29 |
| Trust & Safety | Property Damage | 7 | 6 | 0 | 3.00 |
| Service Experience | Unreliable Service | 6 | 5 | 0 | 2.33 |
| Service Experience | Unresolved Repair | 6 | 6 | 0 | 3.83 |
| Customer Support | Refund Refused | 5 | 4 | 0 | 2.80 |
| Professional Quality | Unprofessional Behaviour | 5 | 4 | 0 | 1.80 |
| Service Experience | Average Service | 5 | 1 | 4 | 0.40 |
| Booking & Availability | Late Arrival | 4 | 4 | 0 | 2.00 |
| Customer Support | Poor Support Handling | 4 | 4 | 0 | 2.75 |
| Customer Support | Support Praise | 3 | 0 | 1 | 0.67 |
| App & Technology | App Malfunction | 2 | 2 | 0 | 0.00 |
| Service Experience | Incomplete Service | 2 | 2 | 0 | 3.00 |
| Service Experience | Incomplete Work | 2 | 2 | 0 | 2.50 |
| Service Experience | Repeated Failure | 2 | 2 | 0 | 3.50 |
| Service Experience | Unresolved Service | 2 | 2 | 0 | 1.50 |
| Booking & Availability | Booking Confirmation Failure | 1 | 1 | 0 | 3.00 |
| Trust & Safety | Injury | 1 | 1 | 0 | 4.00 |
| **Total** | | **1,309** | **419** | **797** | |

Valid sentiment mix: 797 Positive, 419 Negative, 93 Mixed/neutral.

## 6. Source distribution (Valid only)

| Source | Valid records |
|---|---:|
| Google Play Store | 1,076 |
| Apple App Store | 230 |
| Trustpilot | 3 |

The sample is dominated by app-store reviews of a self-selected population; it
is not representative of Urban Company customers.

## 7. Limitations

* **Sample bias.** Public reviews over-represent people motivated to post and
  under-represent silent churners and non-reviewers. A 3-row Trustpilot share
  cannot support cross-source comparison.
* **No behavioural outcome data.** Reviews cannot establish actual 90-day
  repurchase, completed bookings, or causality. `RepeatBookingImpact` is a
  deterministic reading of explicit customer statements only; 1,301 of 1,309
  valid records are `Unclear` because most reviews state no return decision.
* **Mixed analysis methods.** 370 records began as LLM analyses; 265 were then
  re-examined by an AI-assisted secondary review (94 resolved, 171 still
  Incomplete), and 1,110 are deterministic rule-based classifications. They are
  not equivalent in richness. The rule-based layer supplies no analytic fields
  beyond theme/subtheme/sentiment/quote, so its confidence is capped at Medium.
* **Taxonomy coverage.** 945 rule-based records had no specific evidence for any
  canonical subtheme and are `Other / General Experience`.
* **Sentiment.** LLM sentiment was not overridden by keyword rules (the parser
  flags only clear contradictions). Rule-based sentiment is marker/rating
  driven. Both need human spot-checking.
* **Opportunity score.** Not scored anywhere: the data cannot support metric
  impact and customer-side addressability.
* **Language.** The corpus is effectively English/Hinglish Latin-script text
  (176 rows contain any non-ASCII character, mostly punctuation/emoji; 8 rows
  carry Hinglish markers; no Devanagari). Do not claim broad Indian-language
  coverage.
* **Google Sheets.** No live Sheets credentials were available in this
  environment, so the three output tabs were **not** written. The CSVs in
  `dashboard/data/public/` are import-ready and match the tab schemas exactly.
* **n8n.** The live n8n workflow (Ollama-based) was not executed; the analysis
  above was produced outside n8n and merged into the existing output structure.
