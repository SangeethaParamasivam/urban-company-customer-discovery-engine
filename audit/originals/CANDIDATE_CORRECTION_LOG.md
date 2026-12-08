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
