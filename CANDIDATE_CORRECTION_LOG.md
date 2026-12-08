> **Historical document.** Written during an earlier correction stage. Figures such as 57 Valid / 39 Incomplete / 12 groups are superseded by the final results
> (110-row snapshot: 38 Valid, 58 Incomplete, 14 Excluded, 9 aggregate groups). See `README.md` and `IMPLEMENTATION_NOTE.md` for current status.

# Candidate package correction log

This is a separate candidate derived from `Urban-Company-Dashboard-Fixed-2026-12-03.zip`. The source archive was not overwritten.

## Changed
- Fixed fresh-unzip dashboard setup instructions: virtual environment is created before `.venv` commands; Windows and macOS/Linux instructions are included.
- Added a fixed light theme to reduce OS dark-mode contrast surprises.
- Re-labelled the 110-row snapshot as legacy/offline-enriched and added the material 1-star/5-star skew caveat.
- Corrected documentation that incorrectly attributed `Segment`/`QualityStatus` fields to the n8n workflow. The workflow writes its existing 25-column Evidence Log mapping and uses `analysisStatus` internally.
- Corrected live dashboard documentation: raw/eligible counts are not available from the live output tabs; `Analysis_Results` is diagnostic input while the corrected aggregate is recomputed from evidence.
- Corrected stale theme-group and aggregate counts; regenerated the derived dashboard CSVs from the committed legacy evidence snapshot.
- Added evaluator-readiness limitations: no public workflow endpoint, full 1,480 run pending, 600-item limit, append-only outputs, and golden-set/human-validation work outstanding.

## Deliberately not changed
- No Google Sheets tab names, headers, columns, order, values, mappings, spreadsheet IDs, credential references, or append settings.
- No live n8n instance or live Google Sheet data was accessed. No workflow execution, LLM calls, credential use, deployment, or publishing.
- No claims of browser verification or live refresh.
- No fabricated golden-set labels, agreement score, interview findings, row-level smoke-test evidence, or customer retention cohorts.

## Remaining limitations
The repeat and severity rules remain heuristics and need blind human validation before being treated as reliable classifiers. The taxonomy reconciliation is intentionally bounded; unknown subthemes may still need human review. The legacy 110-row snapshot remains skewed and unsuitable for representative conclusions. The golden-set template is blank until a human annotator labels it.


## Consolidated rule and consistency corrections (Dec 3, 2026)

- Tightened negative repeat-booking detection: requires first-person decision language tied to Urban Company/the app/service, or an explicit switch to another provider. Removed generic “fed up with” and generic switch/move false positives.
- Expanded price severity detection for `overcharged`/`overcharging`, hidden charges, price increases, and price-hike wording. Severity remains a heuristic; score 0 means no configured phrase matched.
- Added bounded Theme/Subtheme reconciliation for known categories across n8n and offline Python rules.
- Made offline/live dashboard validity conservative using only columns actually available in `Evidence_Log`: quote verification, canonical theme/sentiment, non-empty subtheme, High/Medium confidence, and blank HumanReviewFlag. This is a proxy, not an exact reconstruction of internal `analysisStatus`, which is not stored in the fixed 25-column sheet schema.
- Added Python and JavaScript regression cases for the audit's repeat false positives, pricing severity examples, taxonomy mismatch and live validity proxy.
- Regenerated the final workflow JSON from source nodes while preserving its base node identities, connections, credentials and Sheets mappings. No Google Sheets header/tab/mapping changes.
- Removed personal identity strings from the final workflow's shared project metadata where present.

Not performed: live n8n execution, Google Sheets writes, browser verification, full 1,480-row run, golden-set human annotation/agreement, public deployment, or evaluator link creation. These require user-controlled accounts, actual human review, or external execution and are not fabricated in this package.


## Final correction addendum — 2026-12-03

This addendum supersedes earlier descriptions where they conflict:

- Generic dissatisfaction such as “fed up with complaining” or “fed up with Urban Company” is not a negative repeat/non-return signal. A clear personal stop/switch decision or an explicit negative future-reliance warning is required. “6 km away I cannot come” remains Unclear.
- The explicit urgent-reliance warning is captured as a stated negative risk, not verified churn or actual 90-day non-return.
- Professional No-Show maps to Booking & Availability; Ease of Use maps to Convenience; unresolved repair remains the primary Service Experience issue when support refusal is secondary.
- Severity is 0–4, handles explicit negation, and does not score a bare price increase as a problem.
- Opportunity is unscored; severity and model confidence are not substitutes for valid theme frequency, 90-day metric impact and customer-side addressability.
- Current offline regression suite: 17 Python tests and 16 JavaScript workflow-node tests pass. No live n8n execution or Google Sheets writes were performed.


## Final AI-classification correction — 2026-12-04

- Added source-evidence checks for recognized AI subthemes and contradiction checks for sentiment. Unsupported classification is marked Incomplete with Low confidence and excluded from valid aggregates.
- Corrected `Poor Work Quality` and `Incomplete Work` taxonomy mapping to `Service Experience`, in line with `prompt.txt`.
- Updated `prompt.txt` to make source-backed theme/subtheme and sentiment selection explicit.
- Updated protected-structure verification to allow only the maintained LLM prompt text in addition to the previously allowed Parse Analysis Code-node body. All other non-code parameters remain protected.
- Offline rerun: 33 Python tests, 30 JavaScript workflow tests, protected-structure verification, and 880/880 JS/Python grounding parity checks passed.
- No live model call, n8n execution, Google Sheets write, deployment, or browser-based dashboard test was performed.
