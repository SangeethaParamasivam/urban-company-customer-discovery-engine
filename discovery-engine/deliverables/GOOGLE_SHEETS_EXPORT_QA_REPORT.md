# Google Sheets Export — QA Report

**File:** `discovery-engine/deliverables/UrbanCompany_1480_GoogleSheets_FINAL_VERIFIED.xlsx`
**Branch:** `sheets-live-refresh` (published V1 on `v1-final` untouched)

## What the export contains

Three tabs with the exact schema, column names and order used by the dashboard and n8n:

| Tab | Rows | Columns |
|---|---:|---:|
| `Evidence_Log` | 1,480 | 25 |
| `Analysis_Results` | 27 | 16 |
| `Bias_Analysis` | 1 | 7 |

- **Evidence_Log**: all 1,480 eligible customer-feedback reviews (0 duplicates, 0 missing required fields), with original `ReviewID` and `ReviewText` preserved byte-for-byte against the eligible input file (`research_input/N8n-testdata_ELIGIBLE_INPUT_1480_rows.csv`); 0 text mismatches; 1,406 exact-substring quotes, 0 non-exact quotes, 74 `Not mentioned` (all Incomplete).
- **Analysis_Results**: 27 Valid-only subtheme groups across 9 themes; `Mentions` sum = 1,309 (matches Valid rows); no duplicate Theme/Subtheme keys.
- **Bias_Analysis**: corrected Valid-only view — 1,309 total, 419 negative, 797 positive, 93 (Mixed; legacy tab reports Mixed under NeutralReviews in the n8n output).

## What the export does NOT contain

- No `QualityStatus`, `Eligible`, `Segment`, `QuoteStatus`, `TaxonomyCorrected`, or other dashboard-derived columns. These are derived at runtime by `enrichment.enrich_evidence` from the 25-column `Evidence_Log`; they are not part of the Google Sheets schema.
- No dashboard-only provenance fields (`AnalysisModel`, `AnalysisMethod`). These live in `dashboard/data/public/dashboard_provenance.csv` and are merged by the dashboard. They are **not** Google Sheets columns and must not be added to `Evidence_Log`.
- No synthetic/manufactured classifications: customer needs, expectations, alternatives, repeat-booking reasons, severity, and opportunity scores are carried as stored in the canonical `evidence_log.csv`.
- No raw-workbook 1,611-row out-of-scope records: only the 1,480 eligible reviews are included.
- No credentials or service-account private keys.

## Processing provenance (actual)

- 1,480 eligible reviews processed by the Discovery Engine.
- 370 original individual LLM analyses (105 initially Valid, 265 flagged Incomplete).
- 265 of those re-examined in an AI-assisted secondary evidence review (94 corrected to Valid, 171 still Incomplete).
- 1,110 records classified by the deterministic rule-based pass (not LLM analyses).
- Final: 1,309 Valid, 171 Incomplete, 0 Excluded.
- 9 themes, 27 subtheme groups.

## Discrepancies vs. the checkpoint figures originally cited (1,480 / 1,215 / 9 / 20)

The underlying data shows **1,309 Valid records and 27 subtheme groups**, not 1,215 Valid / 20 groups. The 1,215 / 265 / 20-group figures are the pre-secondary-review historical state (8 December 2026). The secondary evidence review (9 December 2026) corrected 94 additional records to Valid, yielding 1,309 Valid and 27 subtheme groups. No data was forced to match the older figures.

## Automated checks run (all PASS)

- Tab names exact: `Evidence_Log`, `Analysis_Results`, `Bias_Analysis`.
- Column names and order exact: 25 / 16 / 7.
- Row counts: 1,480 / 27 / 1.
- Unique ReviewIDs: 1,480; duplicate ReviewIDs: 0.
- Missing required fields: 0 for ReviewID, ReviewText, Source, Theme, Subtheme, Sentiment, EvidenceQuote, Confidence.
- Aggregate reconciliation: Mentions sum 1,309 = Valid rows; 9 themes; no duplicate Theme/Subtheme.
- Bias reconciliation: total 1,309 = Valid rows; 419 negative, 797 positive.
- Review text preserved vs. eligible input: 0 mismatches; IDs match eligible input set.
- Quote integrity: 0 non-exact quotes.

## Not tested

- Real Google Sheets connection: no real service-account credentials available in this environment. The export was produced locally and not uploaded to any spreadsheet. Manual upload and verification steps are in `DASHBOARD_GUIDE.md`.
- Live dashboard refresh against the real spreadsheet was not performed.

## Files changed

- `discovery-engine/dashboard/app.py` — (already modified in prior work) Google Sheets integration + `AnalysisModel` KeyError fix.
- `discovery-engine/DASHBOARD_GUIDE.md` — live access, refresh procedure, data limitations sections.
- `README.md` — live access section.
- `discovery-engine/deliverables/UrbanCompany_1480_GoogleSheets_FINAL_VERIFIED.xlsx` — new verified export.
- `discovery-engine/deliverables/GOOGLE_SHEETS_EXPORT_QA_SUMMARY.json` — QA summary.

Protected structures (n8n workflow JSON, tab names, column names/order/mappings, ReviewIDs, review text) were not modified; `verify_protected_structures.py` passes.
PY