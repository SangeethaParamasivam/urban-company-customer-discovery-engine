# Part 1 Audit and Reconciliation — 8 December 2026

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
| **Individually analysed review records** | **1,480** |
| — analysed by the OpenCode LLM runner (before quota exhaustion) | 370 |
| — analysed by the documented deterministic rule-based pass | 1,110 |
| Pending / not individually analysed | 0 |
| Evidence_Log rows written | 1,480 |
| Valid (passed the unchanged Parse Analysis rules) | 1,215 |
| Incomplete (retained for audit, excluded from aggregates) | 265 |
| Excluded (earnings-call / quick-service records in Evidence_Log) | 0 |
| Records carrying a HumanReviewFlag | 265 |
| Records that failed to parse | 0 |

All 265 Incomplete records come from the OpenCode LLM batch; every rule-based
record passed the unchanged validation rules. Validation rules were **not**
modified, relaxed or bypassed for this run.

## 2. Analysis provenance

The OpenCode free-model quota was exhausted after 370 records. The remaining
1,110 records were classified by
`discovery-engine/scripts/rule_based_analysis.mjs`, which reads the evidence
patterns and taxonomy **verbatim out of the unchanged parser**
(`workflows/src/parse_analysis.js`) and applies them to the review text.
Per-review provenance is in `dashboard/data/public/dashboard_provenance.csv`
(`ReviewID, AnalysisModel, AnalysisMethod`); the dashboard reads that file and
labels every record as *LLM (OpenCode)* or *Deterministic rule-based*.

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
aggregate (945 of 1,215). It should be read as "no specific, evidence-supported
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
| `Analysis_Results` Mentions total vs Valid rows | 1,215 = 1,215 |
| `Bias_Analysis` TotalAnalyzedReviews vs Valid rows | 1,215 = 1,215 |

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

Final checkpoint: 1,480 lines, 1,480 unique Review IDs — 1,110 rule-based and
370 LLM records (250 `deepseek-v4.1-flash-free`, 110 `iceman-free`,
5 `hy4-flash-free`, 5 `big-pickle`). Re-rendering after the resolution did not
change the Valid/Incomplete totals (1,215 / 265), only the per-record method for
the 10 affected reviews.

## 5. Theme and subtheme totals (Valid only)

9 themes, 20 subtheme groups, 1,215 mentions.

| Theme | Subtheme | Mentions | Negative | Positive | Avg severity |
|---|---|---:|---:|---:|---:|
| Other | General Experience | 945 | 218 | 663 | 0.51 |
| Service Experience | Excellent Service | 99 | 0 | 98 | 0.02 |
| Booking & Availability | Booking Cancellation | 54 | 49 | 0 | 2.85 |
| Service Experience | Poor Work Quality | 29 | 23 | 1 | 2.97 |
| Booking & Availability | Professional No-Show | 16 | 16 | 0 | 2.56 |
| Trust & Safety | Fraud | 13 | 11 | 0 | 1.92 |
| Convenience | Ease of Use | 10 | 0 | 10 | 0.00 |
| Pricing & Transparency | Price Increase | 7 | 4 | 2 | 1.14 |
| Pricing & Transparency | Unexpected Charges | 6 | 3 | 0 | 1.50 |
| Professional Quality | Rude Behaviour | 6 | 5 | 0 | 3.33 |
| Service Experience | Unresolved Repair | 6 | 6 | 0 | 3.83 |
| Trust & Safety | Property Damage | 6 | 5 | 0 | 3.00 |
| Booking & Availability | Service Unavailability | 4 | 3 | 0 | 1.25 |
| Service Experience | Average Service | 4 | 0 | 4 | 0.00 |
| Booking & Availability | Late Arrival | 2 | 2 | 0 | 1.50 |
| Customer Support | Refund Refused | 2 | 2 | 0 | 1.00 |
| Service Experience | Incomplete Work | 2 | 2 | 0 | 2.50 |
| Service Experience | Unreliable Service | 2 | 2 | 0 | 2.00 |
| App & Technology | App Malfunction | 1 | 1 | 0 | 0.00 |
| Customer Support | Support Praise | 1 | 0 | 0 | 2.00 |
| **Total** | | **1,215** | **352** | **778** | |

Valid sentiment mix: 807 Positive, 562 Negative, 108 Mixed, 3 Neutral.

## 6. Source distribution (Valid only)

| Source | Valid records |
|---|---:|
| Google Play Store | 982 |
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
  deterministic reading of explicit customer statements only; 1,208 of 1,215
  valid records are `Unclear` because most reviews state no return decision.
* **Mixed analysis methods.** 370 records are LLM analyses; 1,110 are
  deterministic rule-based classifications. They are not equivalent in
  richness. The rule-based layer supplies no analytic fields beyond
  theme/subtheme/sentiment/quote, so its confidence is capped at Medium.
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
