# AI quality evaluation — Urban Company Customer Discovery Engine

**Date:** 2026-12-04  
**Evaluation type:** Retrospective comparison of saved analysis outputs; no live LLM inference.

## Benchmark construction

- 50 genuine review records selected from the existing 110-row `dashboard/data/public/evidence_log.csv` snapshot.
- Source mix: 44 Google Play Store and 6 Apple App Store reviews.
- Every case includes original review text, source ReviewID, expected theme, expected subtheme, expected sentiment, expected repeat-booking signal, an exact evidence anchor and an annotation rationale.
- No synthetic review text was added.
- Labels were authored by the assistant for this offline pass. They have not been independently double-annotated or adjudicated and must be treated as a draft benchmark, not a certified gold standard.
- The 50-case distribution is 46 Negative, 3 Mixed, 1 Positive and 0 Neutral. The available 110-row snapshot has only three historically positive labels and no clearly neutral record was confidently selected. Neutral behaviour is tested with a clearly marked offline parser fixture, not a claimed genuine benchmark review. No synthetic review was added to the benchmark.

## Retrospective comparison results

The saved historical Evidence Log output was compared with the draft benchmark labels.

| Dimension | Correct | Total | Match |
|---|---:|---:|---:|
| Theme | 31 | 50 | 62% |
| Subtheme (existing alias normalisation) | 18 | 50 | 36% |
| Sentiment | 47 | 50 | 94% |
| Evidence quote exact substring | 27 | 50 | 54% |

39 of 50 cases had at least one mismatch across theme, subtheme, sentiment or quote.

### Sentiment confusion matrix

| Expected \ Stored | Mixed | Negative | Positive |
|---|---:|---:|---:|
| Mixed | 0 | 3 | 0 |
| Negative | 0 | 46 | 0 |
| Positive | 0 | 0 | 1 |

All three sentiment mismatches were false negatives for Mixed: the stored output flattened reviews containing both meaningful positive and negative experience statements into Negative. No Positive/Negative polarity flip was observed in this 50-case sample. This small sample and draft label set do not establish general sentiment performance.

### Theme confusion matrix

The complete matrix is `discovery-engine/data/audit/manual_benchmark_theme_confusion.csv`. Main error patterns:

- **False positive Customer Support:** some reviews were classified as Customer Support when support was only a secondary complaint alongside service quality, booking cancellation or professional conduct.
- **False negative App & Technology:** a booking-for-someone-else contact-number display failure was assigned to Booking & Availability rather than App & Technology.
- **False negative Service Experience:** incomplete work / poor repair outcome was sometimes assigned to Pricing & Transparency when the review also discussed charges.
- **False positive Pricing & Transparency:** some primary booking or service-delivery failures were assigned to Pricing & Transparency because a fee or charge was also mentioned.

### Subtheme error patterns

The full normalized confusion matrix is `discovery-engine/data/audit/manual_benchmark_subtheme_confusion.csv`. Exact-match performance is low (36%), with errors involving booking cancellation vs service unavailability vs no-show, booking-flow and confirmation failures, generic waiting vs late arrival, and work-quality vs unresolved-repair labels. The benchmark uses the current Python alias normaliser for comparison; labels not covered by existing aliases remain literal and may need taxonomy review.

### Evidence and false quote cases

Only 27/50 stored `EvidenceQuote` values were exact, case-sensitive substrings of their source reviews. The 23 non-exact cases are evidence failures in the historical snapshot. The current parser now has two bounded evidence gates. First, the quote must be one exact continuous source substring; a missing, altered, paraphrased or assembled quote is replaced with `Not mentioned`, and the record is marked Incomplete / Low confidence. Second, for recognised subthemes, the excerpt must itself contain the configured evidence pattern and must not contradict explicit negation; an unrelated exact excerpt is discarded. For a free-form subtheme with no deterministic relevance pattern, an exact quote is retained for a human reviewer, but the record is marked Incomplete / Low confidence and excluded from valid aggregates. These are deterministic checks, not semantic model verification. The raw response remains on the intermediate parser output for audit but is not mapped into any Google Sheets output. The old snapshot was not re-run through live model inference, so its 27/50 historical quote score is unchanged.

## What is not measured

- **Live AI accuracy:** not measured. No Ollama executable/service was available (`127.0.0.1:11434` refused the connection).
- **Unsupported inference rate:** not measured. It requires independent field-by-field review of customerNeed, expectation, trigger, painPoint, experience, repeat fields, alternative, unmetNeed and segmentContext.
- **Current prompt improvement effect:** not measured. The prompt now has more explicit distinctions for service unavailability vs cancellation, booking confirmation vs no-show, booking flow/location errors vs app malfunction, incomplete service vs unresolved repair, professional refusal/conduct vs repair outcome, and primary vs secondary complaints. Only a live model run can show whether Qwen 2.5 3B responds better.
- **Human-review count as a final operational rate:** not measurable until benchmark labels are independently adjudicated. For prioritisation, 39/50 cases have at least one mismatch against the stored historical output; all 50 labels should receive independent review.

## Prompt and implementation changes made

The synchronized prompt now includes a decision order that identifies the actual event, primary reason for the review, narrowest supported subtheme and consistent primary theme before filling the remaining fields. It includes general calibration examples for negation, contrast, mixed sentiment, no-show, late arrival, app malfunction, convenience, waiting without proven lateness and neutral factual descriptions. It also makes quote relevance and retention evidence explicit. Additional event-based distinctions include:
- Professional No-Show vs Late Arrival vs general waiting.
- Poor Work Quality vs Incomplete Work vs Unresolved Repair.
- Concrete App Malfunction vs generic app mention.
- Price increase vs high price vs unexpected/extra charge.
- Professional conduct vs technical service outcome.
- Customer Support as primary issue vs secondary remedy complaint.
- Multiple issues and selection of one primary theme.
- Other / Not mentioned when evidence does not support a specific subtheme.
- `opportunityScore` as the only field allowed to be JSON null, resolving a contradiction in the prior prompt.
- Strict quote sanitization: unverified/paraphrased quotes are discarded; unrelated exact quotes for recognised subthemes are also discarded; exact quotes for free-form subthemes remain visible only with Incomplete / human-review status.
- More explicit rules for service unavailability, booking cancellation, confirmation failure, booking flow/location issues, incomplete service, and professional refusal/conduct.

A case-by-case register for all 39 historical mismatch cases is available at `discovery-engine/data/audit/manual_benchmark_mismatch_review_register.csv`. A separate `discovery-engine/data/audit/label_adjudication_register.csv` records the 10 specified ambiguous cases and three potentially incorrect expected labels (UC-B014, UC-B015 and UC-B016), preserving the original expected theme, subtheme and sentiment. UC-B011 is among the 10 ambiguous cases. No benchmark label was changed to improve the score.

The evaluation is reproducible:
```bash
cd discovery-engine
python scripts/evaluate_manual_benchmark.py
```

Outputs:
- `golden_set/manual_benchmark_50_real_reviews.csv`
- `data/audit/manual_benchmark_evaluation.json`
- `data/audit/manual_benchmark_case_results.csv`
- `data/audit/manual_benchmark_theme_confusion.csv`
- `data/audit/manual_benchmark_subtheme_confusion.csv`
- `data/audit/manual_benchmark_sentiment_confusion.csv`
- `data/audit/manual_benchmark_mismatch_review_register.csv`
- `data/audit/label_adjudication_register.csv` (13 cases; original reference labels preserved)


## Final offline correction pass

The authoritative working copy is the corrected 15-node ChatGPT candidate. The standalone prompt and embedded Basic LLM Chain prompt are synchronized. The Parse Analysis source and embedded Code node are synchronized. The parser now validates quote relevance for recognised subthemes, rejects several explicit-negation contradictions (including not-late, no unexpected charges, and app did-not-crash cases), retains exact-but-unverifiable free-form-subtheme quotes only as Incomplete for human review, and excludes all Incomplete records from aggregation. The prompt now uses a whole-review decision order and examples for the primary-issue, sentiment, evidence and retention distinctions.

These changes have **not** been evaluated against fresh model responses because Ollama is unavailable in this environment. The 31/50, 18/50, 47/50 and 27/50 historical results remain unchanged and must not be described as post-correction model accuracy.
