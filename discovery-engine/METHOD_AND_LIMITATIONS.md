# Method and Limitations

## Research question

How do Urban Company customers describe service experiences, unmet needs, and possible reasons for not booking again within 90 days?

The project is a discovery exercise. It organises public review evidence and generates hypotheses. It does not estimate a 90-day repeat-booking rate.

## Data

### Sources

The raw workbook contains 1,611 rows. After excluding earnings-call and quick-service records, 1,480 are eligible customer feedback. The committed Evidence Log snapshot is a 110-row subset of that population.

| Source | Raw rows | Processed snapshot | Valid records |
|---|---:|---:|---:|
| Google Play Store | 1,361 | 96 | 37 |
| Apple App Store | 245 | 11 | 1 |
| Trustpilot | 3 | 1 | 0 |
| Earnings Call | 2 | 2 | 0 (excluded) |
| **Total** | **1,611** | **110** | **38** |

Raw date range: 2018-06-06 to 2026-11-26.

The data is public customer feedback, not a probability sample. It overrepresents customers motivated to write a review.

The offline audit found 0 duplicate review IDs. It found 63 rows / 38 extra exact-text+source+date repeats, but these are distinct review IDs/users and are retained rather than silently collapsed. Language coverage is effectively English: 0 non-ASCII letters, 0 Devanagari, 0 other non-Latin script, 176 rows with non-ASCII punctuation/emoji, and 8 rows with at least two Hinglish heuristic markers.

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
- Marks eligible rows with exact quotes as `Valid`; eligible rows with unverified/missing quotes as `Incomplete`; earnings/quick-service rows as `Excluded`.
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

## Current local findings

These findings use the 38 Valid records only under the conservative dashboard proxy (eligible + exact quote + canonical theme/sentiment + non-empty subtheme + High/Medium confidence + blank HumanReviewFlag). They are not population estimates.

### Aggregate leaders

| Theme | Subtheme | Mentions |
|---|---|---:|
| Pricing & Transparency | Price Increase | 12 |
| Booking & Availability | Booking Cancellation | 9 |
| Booking & Availability | Professional No-Show | 4 |
| Service Experience | Unresolved Repair | 4 |
| Pricing & Transparency | Unexpected Charges | 3 |
| App & Technology | App Malfunction | 2 |
| Service Experience | Unresolved Service | 2 |
| Customer Support | Support Praise | 1 (positive) |
| Professional Quality | Poor Work Quality | 1 |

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
| 0 | 10 |
| 1 | 1 |
| 2 | 4 |
| 3 | 17 |
| 4 | 6 |

### Theme distribution (Valid review rows)

| Theme | Review rows |
|---|---:|
| Pricing & Transparency | 15 |
| Booking & Availability | 13 |
| Service Experience | 6 |
| Customer Support | 1 |
| App & Technology | 2 |
| Professional Quality | 1 |

The corrected aggregate has 9 subtheme groups across 6 themes. The legacy Bias_Analysis sheet reports 109 valid analyses; the corrected view is 38 records (37 negative, 1 positive). The difference reflects stricter eligibility and exact-quote verification.

## What the evidence supports

The evidence supports exploratory statements such as:

- Pricing transparency and price increases are a recurring subject in this sample.
- Unresolved repairs and booking cancellations appear repeatedly.
- In this 38-record Valid subset, 37 reviews have no explicit return signal and one contains an explicit negative future-reliance warning about urgent service. That warning is not evidence of actual churn, provider switching or a completed 90-day non-return.
- Customer-support complaints often co-occur with an underlying service failure.
- Some reviewers describe unmet needs or suggest improvements.

## What the evidence does not support

The corrected repeat-signal rule returned 37 Unclear and 1 Negative stated future-reliance warning, with 0 explicit Positive or Mixed signals in the 38-record Valid subset. The warning is not verified churn or actual 90-day non-return. This is a limitation of review text, not proof of customer behaviour.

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

- Raw workbook: 1,611 rows, 1,480 eligible. The processed snapshot is 110 rows. The full 1,480-record n8n run is pending; do not describe the project as having processed 500+ records.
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
- Corrected valid severity distribution is 0:10, 1:1, 2:4, 3:17, 4:6. A bare price increase is not scored as a problem; explicit unfairness, no-notice increases, overcharges or hidden/extra charges are required.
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

**Current figures (110-row local snapshot only, not the complete raw dataset):** 96 eligible rows processed; **38 Valid, 58 Incomplete, 14 Excluded**;
**9** Valid-only aggregate groups across 6 themes; 65 exact / 43 non-exact / 2 missing quotes; Valid sentiment 37 negative / 1 positive; Valid repeat signals 37 Unclear / 1 Negative.
Raw-dataset totals (1,611 / 1,480) come from historical audit files that cannot be regenerated here (workbook not included); see `data/audit/LEGACY_README.md`.

**Exact quotes.** `EvidenceQuote` must be an exact substring of the original review. Otherwise the record is Incomplete and `Not mentioned` is emitted in place of the quote.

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
