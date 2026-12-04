# Data Dictionary

## Scope

This dictionary covers the original evidence and aggregate snapshots, the corrected derived dashboard files, and the corrected bias output.

| File | Grain | Rows | Columns |
|---|---|---:|---:|
| `dashboard/data/public/evidence_log.csv` | Original review-level snapshot | 110 | 25 |
| `dashboard/data/public/dashboard_evidence.csv` | Enriched review-level snapshot | 110 | 58 |
| `dashboard/data/public/analysis_results.csv` | Legacy LLM aggregate | 33 | 9 |
| `dashboard/data/public/dashboard_analysis.csv` | Corrected Valid-only aggregate | 9 | 16 |
| `dashboard/data/public/dashboard_bias.csv` | Corrected Valid-only bias summary | 1 | 13 |
| `dashboard/data/public/dashboard_metrics.csv` | Funnel/quality/repeat metrics | 45 | 4 |
| `dashboard/data/public/dashboard_sources.csv` | Source coverage | 4 | 9 |

The derived files never overwrite the originals. The dashboard uses `dashboard_evidence.csv` when present (otherwise `evidence_log.csv`), then recomputes the aggregate, bias, and processed metrics from that same enriched evidence. `dashboard_metrics.csv` supplies offline raw-workbook audit context; the derived aggregate/bias CSVs are retained as artifacts but not trusted as runtime truth.

## Evidence Log (original 25 columns)

Live tab: `Evidence_Log` (25 columns). Local snapshot: `evidence_log.csv` (25 columns). Grain: one review-level analysis record.

| Field | Type | Definition | Notes |
|---|---|---|---|
| `ReviewID` | string | Review identifier, usually extracted from a review URL or source ID | 110 unique values in the snapshot; raw audit found 0 duplicate IDs |
| `ReviewText` | string | Original review text used as the evidence source | Raw evidence; quoted text must be traceable here |
| `Source` | string | Review platform or source label | Google Play Store, Apple App Store, Trustpilot, Earnings Call |
| `Date` | string/date | Review date as supplied by the source | Raw range: 2018-06-06 to 2026-11-26 |
| `ReviewURL` | string | Link to the source review when available | Blank where a source link was unavailable |
| `Rating` | numeric/string | Source star rating when available | Blank values are allowed |
| `Theme` | string | Theme from the canonical allowlist, alias-normalised | 6 themes appear among Valid records |
| `Subtheme` | string | Short label for the main problem or praise, alias-normalised | Not a canonical controlled list; 9 Valid-only groups remain |
| `Sentiment` | string | Sentiment label | Canonical values: Positive, Negative, Neutral, Mixed |
| `CustomerNeed` | string | Need explicitly demonstrated by the review | `Not mentioned` when unsupported |
| `Expectation` | string | Explicit expectation stated by the reviewer | `Not mentioned` when unsupported |
| `Trigger` | string | Booking, service, or event that led to the experience | `Not mentioned` when unsupported |
| `PainPoint` | string | Actual problems described by the reviewer | Suggestions and hypothetical warnings should not be treated as personal events |
| `Experience` | string | Short factual description of the experience | Must not invent successful outcomes |
| `RepeatBookingImpact` | string | Deterministic personal repeat signal or explicit negative future-reliance warning | Positive, Negative, Mixed, or Unclear; a warning is not actual churn or observed 90-day behaviour |
| `RepeatBookingReason` | string | Explicit reason for booking again | `Not mentioned` when Unclear or unsupported |
| `NonReturnSignal` | string | Explicit personal stop/switch statement or explicit negative future-reliance warning | Warnings/advice are stated risk, not actual churn or verified non-return |
| `ReturnBehaviour` | string | Explicit completed repeat booking, renewal, or future intention | May be `Not mentioned` |
| `Alternative` | string | Specific alternative provider or solution named by the reviewer | A hypothetical alternative does not identify one |
| `UnmetNeed` | string | Demonstrated unmet need or explicit suggestion | May be prefixed `Customer suggests:` |
| `SegmentContext` | string | Explicitly named customer groups or personal situation | Do not infer demographics |
| `OpportunityScore` | string/number | Opportunity score, or `Not scored` | Do not derive from severity; score only when frequency, 90-day metric impact and addressability are independently evidenced |
| `EvidenceQuote` | string | Exact continuous passage copied from `ReviewText` | Snapshot: 65 exact, 43 unverified, 2 missing |
| `Confidence` | string | Confidence label | `Low` for every non-Valid record; legacy value preserved in `ConfidenceLegacy` |
| `HumanReviewFlag` | string | Review flag for Incomplete/Excluded records | Populated for 72 derived rows (58 Incomplete + 14 Excluded); legacy value preserved in `HumanReviewFlagLegacy` |

## Derived evidence fields (58-column `dashboard_evidence.csv`)

The derived file keeps the original 25 columns, preserves legacy LLM values in `*Legacy` columns, and adds the fields below.

| Field | Definition |
|---|---|
| `ThemeLegacy`, `SubthemeLegacy` | Original theme/subtheme before normalisation |
| `RepeatBookingImpactLegacy`, `RepeatBookingReasonLegacy`, `NonReturnSignalLegacy`, `ReturnBehaviourLegacy` | Original LLM repeat fields, retained for comparison |
| `OpportunityScoreLegacy`, `ConfidenceLegacy`, `HumanReviewFlagLegacy` | Original LLM triage fields |
| `CustomerNeedLegacy`, `ExpectationLegacy`, `TriggerLegacy`, `PainPointLegacy`, `ExperienceLegacy`, `AlternativeLegacy`, `UnmetNeedLegacy`, `SegmentContextLegacy` | Original LLM context fields before grounding/cleanup |
| `Segment` | `Customer feedback`, `Earnings call`, or `Quick-service` |
| `Eligible` | `True` only for `Customer feedback` |
| `QuoteStatus` | `verified`, `unverified`, or `missing` |
| `QualityStatus` | Offline dashboard-derived status. `Valid` requires eligible feedback, exact quote, canonical theme/sentiment, non-empty subtheme, High/Medium confidence, and blank HumanReviewFlag. `Incomplete` fails one or more checks; `Excluded` is earnings-call/quick-service. This is a conservative proxy because the fixed 25-column n8n Evidence_Log does not store internal `analysisStatus` or missing-key diagnostics. |
| `QuoteVerified` | Boolean equivalent of `QuoteStatus == verified` |
| `RepeatImpactDerived` | Deterministic repeat signal |
| `RepeatReasonDerived` | Deterministic repeat reason |
| `NonReturnSignalDerived` | Deterministic non-return signal |
| `ReturnBehaviourDerived` | Deterministic return behaviour |
| `SeverityDerived` | Deterministic severity (0–4; blank for non-eligible rows) |
| `OpportunityDerived` | `Not scored` until the required opportunity dimensions are supported |
| `LanguageBucket` | `Latin script`, `Devanagari`, `Other non-Latin script`, or `Hinglish markers (heuristic)` |
| `DateParsed` | Parsed datetime from `Date` |
| `RatingNum` | Numeric rating from `Rating` |
| `OpportunityNum` | Numeric opportunity only when a supported score exists; otherwise blank |
| `SeverityNum` | Numeric severity from `SeverityDerived` |

## Current snapshot counts

### Raw workbook audit

| Metric | Value |
|---|---:|
| Raw rows | 1,611 |
| Earnings-call records | 2 |
| Quick-service records | 129 |
| Eligible customer feedback | 1,480 |
| Duplicate review IDs (extra rows) | 0 |
| Exact-text/source/date repeat rows | 63 (38 extra) |
| Non-ASCII rows (any character) | 176 |
| Non-ASCII letter rows | 0 |
| Devanagari rows | 0 |
| Other non-Latin script rows | 0 |
| Hinglish heuristic rows | 8 |

The 63 exact-text repeats have distinct review IDs/users and are not automatically collapsed.

### Processed snapshot

| Metric | Value |
|---|---:|
| Processed rows | 110 |
| Eligible processed rows | 96 |
| Excluded processed rows | 14 |
| Valid rows | 38 |
| Incomplete rows | 58 |
| Quote verified / unverified / missing | 65 / 43 / 2 |
| Valid negative / positive / neutral | 37 / 1 / 0 |
| Valid repeat Unclear / Negative / Positive / Mixed | 37 / 1 / 0 / 0 |
| Valid severity 0 / 1 / 2 / 3 / 4 | 10 / 1 / 4 / 17 / 6 |

### Valid theme count

| Theme | Review rows |
|---|---:|
| Pricing & Transparency | 15 |
| Booking & Availability | 13 |
| Service Experience | 6 |
| Customer Support | 1 |
| App & Technology | 2 |
| Professional Quality | 1 |

### Source coverage

| Source | Raw rows | Processed | Valid |
|---|---:|---:|---:|
| Google Play Store | 1,361 | 96 | 37 |
| Apple App Store | 245 | 11 | 1 |
| Trustpilot | 3 | 1 | 0 |
| Earnings Call | 2 | 2 | 0 |
| **Total** | **1,611** | **110** | **38** |

## Analysis Results

Legacy tab: `Analysis_Results`. Legacy local file: `analysis_results.csv` (33 rows, 9 columns). Corrected derived file: `dashboard_analysis.csv` (9 rows, 16 columns).

The corrected aggregate includes only `Valid` records, normalises Theme/Subtheme aliases, grounds narrative fields, and replaces `REPLACE`/`REPEAT:` artifacts with `Not mentioned`.

| Field | Type | Definition |
|---|---|---|
| `Theme` | string | Normalised primary theme |
| `Subtheme` | string | Normalised subtheme |
| `Mentions` | numeric | Valid records in the group |
| `NegativeMentions` | numeric | Negative records in the group |
| `PositiveMentions` | numeric | Positive records in the group |
| `NeutralMentions` | numeric | Neutral records in the group |
| `AverageSeverity` | numeric | Mean deterministic severity |
| `ThemePriorityScore` | string/numeric | `Not scored` unless all opportunity dimensions are supported; no severity proxy |
| `CustomerNeeds` | string | Joined grounded need summaries |
| `CustomerExpectations` | string | Joined grounded expectation summaries |
| `PainPoints` | string | Joined grounded pain-point summaries |
| `UnmetNeeds` | string | Joined grounded unmet-need summaries |
| `ReturnBookingSignals` | string | Joined repeat/non-return signals |
| `Alternatives` | string | Joined grounded alternatives |
| `SampleQuotes` | string | Up to three verified quotes per group |
| `AverageOpportunityScore` | string/numeric | `Not scored` unless valid frequency, 90-day metric impact and addressability are independently supported |

Leading corrected groups:

| Theme | Subtheme | Mentions | Negative | Positive |
|---|---|---:|---:|---:|
| Pricing & Transparency | Price Increase | 12 | 12 | 0 |
| Booking & Availability | Booking Cancellation | 9 | 9 | 0 |
| Booking & Availability | Professional No-Show | 4 | 4 | 0 |
| Service Experience | Unresolved Repair | 4 | 4 | 0 |
| Pricing & Transparency | Unexpected Charges | 3 | 3 | 0 |
| App & Technology | App Malfunction | 2 | 2 | 0 |
| Service Experience | Unresolved Service | 2 | 2 | 0 |
| Customer Support | Support Praise | 1 | 0 | 1 |
| Professional Quality | Poor Work Quality | 1 | 1 | 0 |

## Bias Analysis

Legacy tab: `Bias_Analysis` (7 columns). Corrected local file: `dashboard_bias.csv` (1 row, 13 columns). The dashboard shows both the corrected row and the legacy total.

| Field | Type | Definition |
|---|---|---|
| `TotalAnalyzedReviews` | integer | Corrected Valid-only records (38) |
| `NegativeReviews` | integer | Corrected Valid-only negative records (37) |
| `PositiveReviews` | integer | Corrected Valid-only positive records (1) |
| `NeutralReviews` | integer | Corrected Valid-only neutral records (0) |
| `SentimentDistribution` | string | Corrected distribution plus Incomplete/Excluded counts |
| `BiasObservation` | string | Self-selection and legacy-vs-corrected explanation |
| `ValidationMethod` | string | Eligibility, quote verification, deterministic rules |
| `IncompleteReviews` | integer | 58 |
| `ExcludedReviews` | integer | 14 |
| `ProcessedSnapshot` | integer | 110 |
| `RawCollected` | integer | 1,611 |
| `LegacyTotalAnalyzedReviews` | integer | 109 from the legacy Bias_Analysis sheet |

The legacy sheet reports 109 valid analyses (106 negative, 3 positive). The corrected view is 38 records (37 negative, 1 positive). The difference is not silently reconciled.

## Metrics and sources files

`dashboard_metrics.csv` columns: `metric`, `value`, `category`, `notes`. Key metrics include raw totals, exclusions, processed/eligible/valid/incomplete/excluded counts, quote integrity, repeat/severity distributions, coverage, legacy counts, Limit value (600), and workflow status.

`dashboard_sources.csv` columns: `source`, `raw_records`, `raw_share_pct`, `processed_records`, `processed_share_pct`, `eligible_records`, `eligible_share_pct`, `valid_records`, `valid_share_pct`.

## Reconciliation caveats

- Raw 1,611; eligible 1,480; processed snapshot 110; valid 38. The full 1,480-record workflow run is pending.
- Incomplete (58) and Excluded (14) records are retained for audit but excluded from the corrected aggregate and bias view.
- Legacy `Analysis_Results` has 33 rows and includes incomplete records; the corrected aggregate has 9 Valid-only groups.
- Legacy `Bias_Analysis` reports 109 valid analyses; the corrected view is 38.
- The 63 exact-text repeats are distinct review IDs/users; the audit does not collapse them.
- Language coverage is effectively English; 8 Hinglish-heuristic rows do not support a broad language claim.
- No field verifies actual 90-day repeat booking.
- Live deduplication is best-effort when append-only tabs contain multiple workflow runs.

### Count concepts are not interchangeable

| Concept | What it counts |
|---|---|
| Raw input records | Rows in `N8n-testdata` as supplied (historically 1,611 raw workbook rows) |
| Appended Google Sheets rows | Cumulative rows in `Analysis_Results` / `Evidence_Log` / `Bias_Analysis` across all runs; includes repeated ReviewIDs |
| Unique ReviewIDs | Distinct review identifiers after deduplication; live mode keeps the last sheet-order row per ReviewID, local CSV does not dedupe |
| Valid / Incomplete / Excluded | Derived quality status of each analysed review; only Valid feeds the aggregate and corrected bias view |
| Historical source-workbook figures | Audit outputs in `data/audit/*`; the workbook is not included and these cannot be regenerated here |
| Current live Google Sheets figures | Whatever the configured spreadsheet contains now; visible only after a successful live refresh |
| Dashboard figures | Counts computed from the currently configured source (local snapshot or live `Evidence_Log`) |

Do not compare these counts directly or present a historical/local snapshot as a live count.


## Final validity and confidence rules (supersede earlier wording above)

- `QualityStatus` (derived snapshot files): `Valid` requires eligible feedback, exact `EvidenceQuote`, canonical theme and sentiment, non-empty subtheme, stored confidence High/Medium, blank `HumanReviewFlag`, **and** fewer than two analytic fields unsupported by the review text (field grounding is approximate and rule-based).
- `Confidence` in derived files and in workflow output is evidence-derived (Low = not Valid; High = no rejected fields and at least two grounded fields; otherwise Medium). The model's own label is preserved only as `ConfidenceLegacy` in derived files.
- `ReturnBehaviour` values begin "Customer-reported past:" or "Intention:" and are never transaction-verified.
- Snapshot counts above (38 Valid, 58 Incomplete, 14 Excluded, 9 aggregate groups) are for the 110-row snapshot only.
