# Method and Limitations

## Research question

How do Urban Company customers describe service experiences, unmet needs, and possible reasons for not booking again within 90 days?

The project is a discovery exercise. It organises public review evidence and generates hypotheses. It does not estimate a 90-day repeat-booking rate.

## Data

### Sources

The raw workbook contains 1,611 rows. After excluding earnings-call and quick-service records, 1,480 are eligible customer feedback. All 1,480 eligible reviews were processed by the Discovery Engine and written to the Evidence Log (final state, 9 December 2026); the earlier 110-row snapshot is historical. Only 370 of the 1,480 received an **original individual LLM analysis**; the other 1,110 are deterministic rule-based classifications that still await individual LLM analysis. "1,480 reviews analysed" therefore describes the processed corpus, not 1,480 LLM calls.

| Source | Raw rows | Analysed (Evidence_Log) | Valid records |
|---|---:|---:|---:|
| Google Play Store | 1,361 | 1,247 | 1,076 |
| Apple App Store | 245 | 230 | 230 |
| Trustpilot | 3 | 3 | 3 |
| Earnings Call | 2 | 0 (excluded at input) | 0 |
| **Total** | **1,611** | **1,480** | **1,309** |

Raw date range: 2018-06-06 to 2026-11-26.

The data is public customer feedback, not a probability sample. It overrepresents customers motivated to write a review.

The offline audit found 0 duplicate review IDs. It found 63 rows / 38 extra exact-text+source+date repeats, but these are distinct review IDs/users and are retained rather than silently collapsed. Language coverage is effectively English: 0 non-ASCII letters, 0 Devanagari, 0 other non-Latin script, 176 rows with non-ASCII punctuation/emoji, and 8 rows with at least two Hinglish heuristic markers.

### Analysis execution (8 December 2026)

The n8n workflow was not re-executed. Analysis was produced by two external
processes that write into the existing checkpoint → render → validation path:

1. `workflows/scripts/run_opencode_analysis.py` — OpenCode free-model batches.
   It completed **370** reviews (`opencode/deepseek-v4.1-flash-free` and other
   free models) before the account quota was exhausted; its batches then timed
   out. Those 370 records are preserved unchanged in
   `data/audit/opencode_full/checkpoint.jsonl`.
2. `scripts/rule_based_analysis.mjs` — a deterministic classifier for the
   remaining **1,110** reviews. It imports the evidence patterns, negation
   patterns and subtheme→theme map directly from the unchanged parser, assigns
   the canonical subtheme whose pattern matches first, copies the matching
   sentence as a verbatim `EvidenceQuote`, derives sentiment from the review's
   own markers (falling back to the store rating), and leaves every optional
   analytic field as `Not mentioned`.

Both stages are rendered through `render_from_checkpoint.mjs` and validated by
the unchanged `parse_analysis.js`, so no validation rule was relaxed for this
run. At the end of 8 December (pre-secondary-review, historical state) the result
was 1,215 Valid and 265 Incomplete records. The 265 Incomplete records are all LLM attempts whose free-form
subtheme or quote failed validation; they remained in the Evidence Log with
`HumanReviewFlag` set.

### Secondary evidence review (9 December 2026)

Those 265 flagged records were then re-examined in an **AI-assisted secondary
evidence review**: each one was checked against its original review text in 11
batches of 25 (the last held 15). **94 were corrected to Valid** by fixing the
subtheme and/or supplying an exact, subtheme-relevant quote; **171 remain
Incomplete** with a per-record reason. The integrated output is
`data/audit/opencode_full/checkpoint_final.jsonl` (1,480 unique IDs); the
original checkpoint is preserved byte-for-byte.

Final verified position: **1,309 Valid / 171 Incomplete** over 1,480 processed
reviews, **27 subtheme groups across 9 themes**.

| Processing stage | Records |
|---|---:|
| Total eligible reviews processed by the Discovery Engine | 1,480 |
| Original individual LLM analyses | 370 |
| — initially Valid | 105 |
| — initially Incomplete | 265 |
| Secondary evidence review of the 265 flagged records | 265 |
| — corrected to Valid | 94 |
| — still Incomplete | 171 |
| Final Valid records | 1,309 |
| Rule-based records awaiting individual LLM analysis | 1,110 |

The 265 secondary-reviewed records are a **subset of the original 370 LLM
analyses** — not 265 additional individual LLM analyses — and the review was
AI-assisted pattern checking, **not independent human adjudication**. The 1,110
rule-based records still await an individual LLM analysis.

Method-level caveat: the LLM and rule-based records are not equivalent. The
rule-based layer carries no analytic fields beyond theme, subtheme, sentiment
and quote, so its confidence is capped at Medium. Where no canonical evidence
pattern matches, it labels the review `Other / General Experience` (945 records,
mostly very short generic comments). That bucket means "no specific theme
found", not a discovered theme.

### Privacy treatment

The public fallback files were privacy-reviewed before inclusion. Personal names and an identified specific address reference were redacted, and three Google Play deep links were blanked. The original unredacted CSVs are excluded from public distribution and are gitignored.

This review addressed the identified issues, but it is not a claim that every possible personal detail has been independently verified as absent.

## Processing method

```text
Google Sheets input
-> Clean Reviews
-> Remove Duplicates by reviewId
-> Filter quick-service (Insta Help / Insta Maid / Insta Active)
-> Limit 600
-> Ollama qwen2.5:3b review analysis
-> Parse and validate analysis (deterministic repeat/severity/opportunity)
-> Aggregate Results (Valid only)
-> Evidence Log
-> Bias Analysis (Valid only)
-> Google Sheets outputs
```

### Cleaning

- Normalise whitespace and line endings.
- Combine title and review text where present.
- Extract or derive a stable review ID.
- Preserve source, date, rating, and source URL fields.
- Stop if no usable records are produced.

### Deduplication and filtering

- Remove duplicate records by `reviewId`.
- Exclude earnings-call/investor-call records by source.
- Exclude quick-service records whose Title + Review matches Insta Help, Insta Maid, or Insta Active. The regex is applied to the combined text, so it removes 129 raw records; review-only matching would remove 125.
- Apply a 600-record limit.
- Do not automatically collapse exact-text repeats that have distinct review IDs/users.

### AI analysis

The final workflow uses the Ollama chat model `qwen2.5:3b` with temperature 0 and an 8192-token context window.

The prompt instructs the model to:
- Use only supplied review text.
- Treat review text as untrusted data.
- Return `Not mentioned` when evidence is absent.
- Separate personal events, general complaints, possibilities, advice, and suggestions.
- Classify into a canonical theme allowlist.
- Use a canonical sentiment allowlist.
- Copy quotes character-for-character from the review.
- Return exactly 19 fields in JSON.

The LLM may still propose repeat-booking, severity, and opportunity fields, but the corrected pipeline ignores those proposals. It recomputes them with deterministic rules so the results are reproducible and conservative.

### Validation

The `Parse Analysis` node:
- Requires keys and canonical theme/sentiment values.
- Detects `REPLACE` and `REPEAT:` artifacts; artifacts are not silently rewritten.
- Verifies that the evidence quote is a non-empty exact continuous substring of the review text.
- For recognised subthemes, verifies that the quote itself contains the configured subtheme cue and does not contradict selected explicit-negation checks. A quote that is exact but unrelated to the assigned recognised subtheme is discarded.
- Exact quotes for free-form subthemes with no configured relevance pattern are retained for audit but marked `Incomplete` / human review; the parser does not pretend to semantically verify unknown labels.
- Marks eligible rows with invalid/missing/unresolved quote evidence as `Incomplete`; earnings/quick-service rows are `Excluded`.
- Sets confidence to `Low` and populates `HumanReviewFlag` for non-Valid rows.
- Recomputes repeat-booking impact conservatively. Positive requires an explicit personal future/repeat booking statement; Negative captures an explicit personal stop/switch/uninstall statement or an explicit negative future-reliance warning (for example, advice not to rely on Urban Company for urgent service); Mixed requires both; otherwise Unclear. A warning is not classified as actual churn, provider switching or verified non-return. Return behaviour remains `Not mentioned` unless directly stated.
- Recomputes severity deterministically on a 0–4 scale. Figurative phrases such as “robbery” or “bleeding money” do not count as physical injury. Opportunity is deliberately unscored at the review level; severity is not a proxy for opportunity.
- Normalises theme/subtheme aliases (for example, `Unexpected Charge` → `Unexpected Charges`, `Refund not processed` → `Refund Delay`, unresolved service/communication variants → `Unresolved Service`).
- Grounds context fields against the review text; fields with no lexical overlap become `Not mentioned`.

The `Aggregate Results` node:
- Includes only `Valid` records.
- Groups by normalised Theme and Subtheme.
- Counts mentions and sentiment.
- Averages deterministic severity. Opportunity remains `Not scored` unless valid theme frequency, plausible impact on the 90-day completed-repeat metric, and customer-side addressability can each be independently supported. The current public-review snapshot does not establish the latter two dimensions.
- Keeps at most three verified sample quotes per group.
- Deduplicates exact quote strings.
- Never adds an unverified quote to SampleQuotes.

## Historical local findings (110-row snapshot era)

**Historical.** The block below was computed on the earlier 110-row snapshot under
the conservative dashboard proxy and is kept for traceability only. The current
position is the 1,480-record reconciliation (1,309 Valid / 171 Incomplete,
27 subtheme groups across 9 themes) described above and in
`AUDIT_RECONCILIATION_2026-12-08.md`.

These findings use the 38 Valid records only under the conservative dashboard proxy (eligible + exact quote + canonical theme/sentiment + non-empty subtheme + High/Medium confidence + blank HumanReviewFlag). They are not population estimates.

### Aggregate leaders

| Theme | Subtheme | Mentions |
|---|---|---:|
| Pricing & Transparency | Price Increase | 17 |
| Booking & Availability | Booking Cancellation | 10 |
| Pricing & Transparency | Unexpected Charges | 7 |
| Customer Support | Poor Support Handling | 4 |
| Service Experience | Unresolved Repair | 5 |
| Booking & Availability | Professional No-Show | 4 |
| Service Experience | Unresolved Service | 4 |

### Valid evidence sentiment

- Negative: 37
- Positive: 1
- Neutral: 0

### Deterministic repeat-booking signals (Valid)

- Unclear: 37
- Negative: 1
- Positive: 0
- Mixed: 0

### Deterministic severity (Valid; corrected 0–4 scale)

| Severity | Records |
|---:|---:|
| 0 | 16 |
| 1 | 2 |
| 2 | 7 |
| 3 | 24 |
| 4 | 8 |

### Theme-group and category distinction

The current valid aggregate (`dashboard_analysis.csv`, final 9 December 2026
state) contains **27 subtheme groups across all 9 taxonomy themes**:

- Other (947 mentions — `General Experience`, i.e. no specific evidence)
- Service Experience (171)
- Booking & Availability (101)
- Pricing & Transparency (28)
- Trust & Safety (21)
- Convenience (15)
- Customer Support (12)
- Professional Quality (12)
- App & Technology (2)

Theme and subtheme counts reconcile exactly with the Valid rows in the Evidence
Log (1,309 mentions = 1,309 Valid records); this is asserted by
`scripts/verify_final_outputs.py`.

The corrected Valid view reports 1,309 valid analyses (797 positive, 419
negative, 93 mixed). The legacy Bias_Analysis sheet reports 109
valid analyses from an earlier run; the two are not directly comparable.
Deterministic severity across the 1,309 Valid records: 951 at 0, 3 at 1, 51 at
2, 247 at 3 and 57 at 4.

## What the evidence supports

The evidence supports exploratory statements such as:

- Pricing transparency and price increases are a recurring subject in this sample.
- Unresolved repairs and booking cancellations appear repeatedly.
- In the 1,309-record Valid set, 1,301 reviews have no explicit return signal; 5 state an explicit positive and 3 an explicit negative personal return decision. Those warnings are not evidence of actual churn, provider switching or a completed 90-day non-return.
- Customer-support complaints often co-occur with an underlying service failure.
- Some reviewers describe unmet needs or suggest improvements.

## What the evidence does not support

The corrected repeat-signal rule returned 1,301 Unclear, 5 Positive and 3 Negative across the 1,309-record Valid set. None of these are verified churn or actual 90-day non-return. This is a limitation of review text, not proof of customer behaviour.

The evidence does not support:

- A 90-day repeat-booking rate.
- A causal claim that a specific theme causes churn.
- A representative share of dissatisfied Urban Company customers.
- A claim that reviewers who complained actually stopped booking.
- A claim that non-reviewers have the same experience.
- A validated ranking of themes by severity or opportunity.
- A claim that all personal details have been removed from the public files.

## Limitations

### Sample limitations

- Raw workbook: 1,611 rows, 1,480 eligible. All 1,480 eligible reviews are in the Evidence Log (final state 9 December 2026), but only 370 received an original individual LLM analysis; 1,110 are deterministic rule-based classifications pending individual LLM analysis. Do not describe the 1,480 figure as 1,480 individual LLM analyses.
- Self-selected public reviews.
- Heavy concentration in Google Play Store (1,361 of 1,611 raw rows).
- Limited representation of Apple App Store and Trustpilot; only 2 earnings-call records.
- Date range includes old and recent reviews without a sampling frame.
- No verified customer-level booking history.
- Language coverage is effectively English: no Devanagari or other non-Latin script and only 8 Hinglish-heuristic rows. Indian-language sentiment may be missing.

### Measurement limitations

- AI narrative labels are not human-validated against a golden set.
- Deterministic severity can still under- or over-assign edge cases; it is triage, not a validated ranking.
- Opportunity is not numerically scored in this release. The intended opportunity framework is valid deduplicated frequency × plausible 90-day repeat-booking impact × customer-side addressability. Because public reviews alone do not independently establish metric impact or addressability, the project leaves the score unavailable rather than substituting severity or inventing precision.
- Theme and subtheme aliases reduce but do not eliminate fragmentation; 9 corrected subtheme groups remain.
- Exact `REPLACE`/`REPEAT:` artifacts are converted to `Not mentioned` in derived aggregate fields, but legacy fields and unverified quotes can retain them for audit.
- Quote integrity: 65 of 110 `EvidenceQuote` values are exact substrings of `ReviewText`; 43 are unverified and 2 are missing. Only the 38 Valid records and verified quotes feed the corrected aggregate.
- Corrected valid severity distribution is 0:17, 1:2, 2:7, 3:23, 4:8. A bare price increase is not scored as a problem; explicit unfairness, no-notice increases, overcharges or hidden/extra charges are required.
- The legacy Bias_Analysis sheet (109 valid analyses) and the corrected Valid-only view (38 records) have a reconciliation gap. The dashboard shows both rather than reconciling them.
- Legacy evidence sentiment counts differ from corrected valid-only counts.
- Some source URLs and ratings are missing.

### Behavioural limitations

- The dataset cannot distinguish actual returners from non-returners.
- Silent churn is invisible.
- A review-stated intention is not verified behaviour.
- A technician revisit for the same unresolved job is not a repeat purchase.
- A renewal attempt without completion is not a completed repeat booking.

### Operational limitations

- The n8n workflow appends to the output tabs.
- Multiple runs can create duplicate rows in Google Sheets.
- The dashboard deduplicates live evidence by `ReviewID` and live aggregate rows by `Theme` + `Subtheme`, keeping the last occurrence.
- Without run identifiers, the deduplicated live view is a best-effort latest view, not a guaranteed single-run snapshot.
- Live Google Sheets refresh was not verified because no read-only service-account credentials were configured during the audit.

## Validation plan

1. Trace each theme claim to original review text.
2. Verify every quotation against `ReviewText`, not against aggregate narrative fields.
3. Have a human review a sample of AI classifications.
4. Compare findings with survey or interview evidence.
5. Use actual booking data to test 90-day return hypotheses.
6. Treat missing coverage as a research question, not as evidence of absence.

## Bottom line

The project is useful for discovery and hypothesis generation. It is not a retention scorecard, causal model, or representative customer survey.


## Evidence grounding and derived confidence (final completion pass)

**Status: approximate, rule-based validation. It is not human validation and not semantic-model validation.** It reduces unsupported model output; it does not prove a field is correct.

**Dashboard snapshot figures (110-row local snapshot only, not the complete raw dataset):** 96 eligible rows processed; **38 Valid, 58 Incomplete, 14 Excluded**;
**9** Valid-only dashboard aggregate groups across 5 theme groups; 65 exact / 43 non-exact / 2 missing quotes; Valid sentiment 37 negative / 1 positive; Valid repeat signals 37 Unclear / 1 Negative. These status totals come from the Python-side snapshot pipeline, not a fresh execution of the current n8n JavaScript parser; see the parser/snapshot caveat above.
Raw-dataset totals (1,611 / 1,480) come from historical audit files that cannot be regenerated here (workbook not included); see `data/audit/LEGACY_README.md`.

**Evidence quotes.** `EvidenceQuote` must be an exact continuous substring of the original review. For recognised subthemes it must also contain the configured evidence cue and not contradict selected explicit negation checks. Invalid or unrelated quotes are replaced with `Not mentioned`. Exact quotes for free-form subthemes are retained for audit but force Incomplete / human review because quote-to-label relevance is not machine-verifiable.

**Field grounding.** For each of customer need, expectation, trigger, pain point, experience, unmet need, alternative and segment context:
1. Strip analysis boilerplate words ("customer wants", "service", "issue", ...), which carry no evidence.
2. Reduce the remaining words to stems and map them to equivalent-word groups (for example arrive/turn up/show, price/charge/fee/fair/affordable, fix/repair/resolve, fraud/trust/reliable).
3. Accept the field only if at least half of its concepts, and at least two when it has two or more, appear in the review. A single shared word is not accepted.
4. Reject any number that does not appear in the review. Non-Latin review text cannot be checked and makes the record Incomplete.
Rejected values are replaced by `Not mentioned`. Two or more rejected fields make the record Incomplete.

**Known weaknesses.** Equivalent-word groups are hand-written and small. Abstract but reasonable labels (for example an inferred need that the reviewer never states in words) are rejected by design; some genuine paraphrases outside the groups may also be rejected.
On the 110-row snapshot 256 populated field values were grounded and 129 rejected. This has **not** been compared against human labels, and no agreement rate exists.

**Confidence.** Derived only from validated evidence: Low if the record is not Valid; High if Valid with no rejected fields and at least two grounded fields; otherwise Medium. The model's own confidence label is ignored (it is kept only as `ConfidenceLegacy` in derived snapshot files).

**Repeat terminology.** `ReturnBehaviour` entries are "Customer-reported past: ..." or "Intention: ...". They are never transaction-verified bookings.

**Recurring repair.** An unresolved or recurring repair (for example "problem resurfaces") is Service Experience / Unresolved Repair with severity 4 on the existing 0-4 scale.


### Taxonomy clarification

Poor Work Quality and Incomplete Work are classified under **Service Experience**. This is a taxonomy grouping change, not evidence of a change in customer behaviour or the underlying 90-day repeat-booking metric.

### Sentiment validation limitation

Sentiment remains an LLM-classified interpretive field. The deterministic parser does not reject sentiment labels using positive/negative keyword contradiction rules, because such rules can misread negation (for example, “don't recommend”), historical phrasing, and mixed clauses. Review sentiment against the original text during qualitative QA; a label should not be treated as independently verified by a keyword check.


### Dashboard theme groups versus legacy categories

The current Valid-only dashboard aggregate contains **five theme groups**: Pricing & Transparency, Booking & Availability, Service Experience, App & Technology, and Customer Support. The separate legacy `analysis_results.csv` contains **six categories** because it retains Trust & Safety. These are different outputs and must not be described as one shared theme count.


## 2026-12-04 benchmark evaluation addendum

A 50-case review benchmark was created from the existing 110-row processed snapshot. It contains 44 Google Play Store reviews and 6 Apple App Store reviews, each with a manually selected exact evidence anchor, expected theme, subtheme, sentiment and annotation rationale. No synthetic review text was added. The annotations were authored by the assistant for offline evaluation and have **not** been independently adjudicated; they are a draft benchmark, not a certified gold standard.

The stored historical `dashboard/data/public/evidence_log.csv` classifications were compared with the draft labels. Results: theme 31/50 (62%); subtheme 18/50 (36%) after the existing Python alias normalisation; sentiment 47/50 (94%); exact, case-sensitive evidence quote substring 27/50 (54%). Thirty-nine of fifty cases had at least one mismatch across theme, subtheme, sentiment or quote. The three sentiment mismatches were reviews with meaningful positive and negative clauses stored as Negative rather than Mixed.

This comparison is retrospective. The ZIP does not contain raw Ollama responses, and Ollama was unavailable during this verification, so it is not a live inference evaluation and cannot establish the accuracy of the updated prompt. Unsupported-inference rate is not calculated: that requires an independent field-by-field review of the generated fields. All 50 annotations should be independently adjudicated, and the 39 mismatching cases should be prioritised for review.

The prompt was strengthened on 2026-12-04 with explicit semantic distinctions for no-show versus late arrival, generic waiting, poor work quality versus incomplete work versus unresolved repair, app malfunction versus generic app mentions, pricing distinctions, professional conduct versus service outcome, support as a primary versus secondary issue, and conservative use of Other/Not mentioned. The standalone prompt and embedded n8n prompt are byte-for-byte synchronized. These are prompt and offline regression improvements only; their effect on live model outputs remains unmeasured.

The reproducible evaluator is `scripts/evaluate_manual_benchmark.py`. It writes a JSON summary, per-case comparisons and confusion matrices to `data/audit/manual_benchmark_*`. See `TEST_REPORT.md` for all final offline checks and live-integration limitations.


The separately referenced 1,695-row historical workbook was not present in either uploaded ZIP. The packaged audit metadata instead reports 1,611 raw rows and 1,480 eligible rows. The workbook itself was not available for hash comparison or preservation verification; only the included 110-row source snapshot and its ReviewID/ReviewText pairs were verified unchanged.


## Final targeted AI-quality correction pass (2026-12-04)

The maintained prompt now uses a whole-review decision order to identify the actual event, primary complaint/experience, supported subtheme and consistent theme before extracting other fields. It includes general examples for negative recommendation language, historical contrast, mixed experiences, late arrival, no-show, app loading failure, ease of use, generic waiting and neutral factual descriptions. It explicitly separates satisfaction from repeat intent and requires the quote to support the assigned primary subtheme.

The JavaScript parser adds bounded quote-to-subtheme checks for recognised labels and selected negation safeguards. An exact quote that cannot be relevance-checked for a free-form subtheme is not silently treated as valid: it is retained only for audit, with Incomplete / Low confidence / human review, and is excluded from valid aggregates. The Python dashboard proxy cannot independently reproduce every internal JavaScript validation; it uses the existing fixed `HumanReviewFlag` field and must not be described as identical to the n8n parser.

No live Ollama inference was possible in this environment. The historical benchmark results (theme 62%, subtheme 36%, sentiment 94%, exact quote 54%) remain unchanged and do not measure the effect of the updated prompt/parser.
