# Urban Company 90-Day Repeat Booking Discovery Engine

This repository contains an exploratory research workflow and Streamlit dashboard for analysing Urban Company customer reviews. It is designed to surface recurring experience themes, unmet needs, and possible repeat-booking signals from public feedback.

It does **not** measure actual 90-day retention, prove causality, or represent all Urban Company customers. The outputs are discovery signals and hypotheses for further validation.

## Project components

| Component | Location | Purpose |
|---|---|---|
| Streamlit dashboard | `discovery-engine/dashboard/` | Explore review evidence, themes, repeat-booking signals, quality status, and data-quality caveats |
| n8n workflow | `discovery-engine/workflows/` | Clean, classify, aggregate, and write review evidence to Google Sheets |
| Public fallback data | `discovery-engine/dashboard/data/public/` | Privacy-reviewed snapshot plus derived `dashboard_*.csv` files used when live Google Sheets access is not configured |
| Offline audit and build scripts | `discovery-engine/scripts/` | Audit the raw workbook, apply deterministic rules, and rebuild the derived dashboard data |
| Golden-set template | `discovery-engine/golden_set/` | 20 real review records for blind human annotation; labels and agreement are intentionally blank pending human review |
| Audit and method documents | `discovery-engine/` | Inspection, audit, data dictionary, workflow guide, limitations, and AI evidence log |

## Dashboard quick start

From the repository root on Windows PowerShell:

```powershell
cd discovery-engine\dashboard
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m streamlit run app.py
```

On macOS/Linux, use `python3 -m venv .venv`, then `source .venv/bin/activate`, `python -m pip install -r requirements.txt`, and `python -m streamlit run app.py`. Open `http://localhost:8501`.

The dashboard starts from local public CSV files. Google Sheets refresh is optional and read-only; it requires separately configured credentials. A local launch does not prove live Sheets connectivity or evaluator access.

See `discovery-engine/DASHBOARD_GUIDE.md` for setup and troubleshooting.

## Legacy local snapshot (not current workflow output)

The figures below describe a **legacy, offline-enriched 110-row snapshot**, not a fresh run of the current n8n workflow. Raw-workbook totals are inherited from the local audit files and are not included in the public archive as a reproducible raw source. The full 1,480-record workflow run is pending. Do not present these figures as current production output or as a representative sample.

| Item | Value |
|---|---:|
| Raw workbook rows | 1,611 |
| Earnings-call records | 2 |
| Quick-service records | 129 |
| Eligible customer feedback | 1,480 |
| Processed Evidence Log snapshot | 110 |
| Eligible processed records | 96 |
| Valid records (legacy offline rule: eligible + exact quote) | 57 |
| Incomplete records (eligible, quote unverified/missing) | 39 |
| Excluded records in snapshot | 14 |
| Corrected aggregate groups (rebuilt rules) | 12 |
| Evidence sentiment (Valid only) | 56 negative, 1 positive, 0 neutral |
| EvidenceQuote integrity | 65 exact, 43 non-exact, 2 `Not mentioned` |
| Duplicate review IDs in raw workbook | 0 |
| Exact-text/source/date repeats | 63 rows / 38 extra; distinct IDs/users, not auto-deduplicated |
| Date range | 2018-06-06 to 2026-11-26 |
| Non-ASCII letters / Devanagari / other scripts | 0 / 0 / 0 (176 rows contain non-ASCII punctuation or emoji) |
| Hinglish heuristic | 8 rows with at least two markers |

**Important sample-bias warning:** this snapshot is sharply skewed toward 1-star reviews (83/110, 75%) and contains only 3 five-star reviews (2.7%). The 57 Valid records contain 56 negative and 1 positive review. No five-star review survived as Valid. Therefore the Valid-only sentiment and theme rankings are not representative of the overall review pool; the “Price Increase” count of 17 is a descriptive count within this selected subset, not a population-level priority estimate.

Leading valid-only aggregate subthemes (within this skewed legacy subset only):

| Theme | Subtheme | Mentions |
|---|---|---:|
| Pricing & Transparency | Price Increase | 17 |
| Booking & Availability | Booking Cancellation | 10 |
| Pricing & Transparency | Unexpected Charges | 7 |
| Service Experience | Unresolved Repair | 5 |
| Customer Support | Poor Support Handling | 4 |
| Booking & Availability | Professional No-Show | 4 |
| Service Experience | Unresolved Service | 4 |

Subtheme aliases reduce fragmentation (for example, `Unexpected Charge` collapses into `Unexpected Charges`, `Refund not processed` into `Refund Delay`, and unresolved service/communication variants into `Unresolved Service`). Twelve groups remain after bounded taxonomy reconciliation; unknown/free-form subthemes can still require human review.

Quote integrity is uneven in the 110-row snapshot: 65 `EvidenceQuote` values are exact substrings of `ReviewText`, 43 are not, and 2 are missing. The legacy corrected aggregate uses only the 57 Valid records and only verified quotes. Incomplete records are retained for audit but excluded from the aggregate. These are legacy offline-enrichment statuses, not the current n8n `analysisStatus` values. The current dashboard recalculates a stricter quality proxy from the fields available in the fixed 25-column Evidence_Log; it cannot exactly reconstruct internal missing-key validation because that status is not stored in the sheet. Verify quotations against `ReviewText` before publication.

The legacy `Bias_Analysis` sheet reports 109 valid analyses (106 negative, 3 positive). The corrected valid-only view is 57 records (56 negative, 1 positive); 56 have Unclear repeat impact and one contains an explicit negative future-reliance warning. That warning is not verified churn or actual 90-day non-return. The dashboard quality proxy also requires canonical theme/sentiment, a non-empty subtheme, High/Medium confidence and a blank HumanReviewFlag; the fixed Evidence_Log schema does not expose internal missing-key validation. The live sheet was not accessed in this environment, so the legacy figures were not independently re-verified.

## Evaluator-readiness status (static package audit)

This archive is a local project package, **not a publicly hosted evaluator link**. The n8n workflow still depends on the owner's private Google Sheet/OAuth credential and a locally available Ollama `qwen2.5:3b` model. No public runnable workflow endpoint, sample input sheet, or evaluator credentials are included. The dashboard code has been statically tested, but the current candidate has not been browser-launched or live-refreshed in the user environment; launch it locally using the steps above.

The 600-item n8n Limit processes at most the first 600 filtered rows in sheet order per run; it does not automatically cover all 1,480 eligible records. Output tabs append rows, so back up existing output data and clear only data rows (never headers) before a deliberate clean run. No full run was performed while preparing this archive.

A 20-review blind-annotation template using real records from the legacy snapshot is included in `discovery-engine/golden_set/`. It is not yet human-labelled; agreement calculation, documented failure examples, and human corrections/rejections remain outstanding. No labels or agreement rate have been fabricated. Customer reviews also do not identify true 90-day returner/non-returner cohorts; those require booking data or validated interviews.

## Workflow summary

The corrected Part 1 workflow is `discovery-engine/workflows/Urban Company Customer Discovery Engine FINAL - PART 1 COMPLETE.json`.

- SHA-256: `406E058CE9C86059DCAF1A7B8280977E609F5F1005E08B68F3EE6B12788B11D3`
- Size: `94,509` bytes (UTF-8, LF line endings)
- Structure: 17 nodes, 12 connection groups, Limit value 600, 7 quick-service patterns
- Existing node identities, positions, connections, Google Sheet ID, tab mappings, and credential references are preserved.

Flow:

```text
Google Sheets input -> Clean Reviews -> Remove Duplicates -> Filter InstaHelp -> Limit
-> Basic LLM Chain (Ollama qwen2.5:3b) -> Parse Analysis
-> Aggregate Results -> Analysis_Results
-> Evidence Log -> Evidence_Log
-> Bias Analysis -> Bias_Analysis
```

The corrected workflow includes:
- Exact review-ID deduplication and earnings-call/quick-service exclusion.
- Exact substring verification for evidence quotes; unverified quotes become Incomplete with Low confidence.
- Conservative personal repeat-booking rules plus explicit negative future-reliance warning detection; warnings are not treated as verified churn.
- Deterministic 0–4 severity with explicit negation handling. Opportunity is not scored from severity and remains unavailable until valid frequency, 90-day metric impact and customer-side addressability are independently evidenced.
- Bounded Theme/Subtheme consistency rules for known category pairs.
- Valid-only aggregation and bias views; Incomplete and Excluded records are not counted.
- Theme/subtheme alias normalisation and `REPLACE`/`REPEAT:` artifact handling.
- A maximum of three verified sample quotes per aggregate group.
- Existing Google Sheets mappings and workbook configuration preserved.

The actual configured input tab is `N8n-testdata`, not `Test_Reviews`. This discrepancy is documented rather than silently rewritten. Older workflow exports have been moved to `workflows/archive/legacy_exports/`; import only the final Part 1 complete JSON.

See `discovery-engine/WORKFLOW_GUIDE.md` for node-level details.

## Evidence and data handling

- The original unredacted dashboard CSVs are excluded by `.gitignore` and must not be published.
- The dashboard reads privacy-reviewed `dashboard_evidence.csv` (or falls back to `evidence_log.csv`) unless a live read-only refresh succeeds. It then recomputes aggregate, bias, and processed metrics from the same enriched evidence; `dashboard_metrics.csv` supplies offline raw-workbook audit context only.
- The offline audit reads the raw workbook and writes `discovery-engine/data/audit/*.csv`; it never calls n8n, Google Sheets, or an LLM.
- The Google Sheets integration uses read-only scope and never writes to the spreadsheet.
- The dashboard deduplicates live `Evidence_Log` rows by `ReviewID`, keeping the last occurrence. Live `Analysis_Results` is read for schema/row-count diagnostics but the corrected aggregate is recomputed from live evidence; no deduplicated live aggregate is claimed. This is a best-effort latest-evidence view when the append-only tabs contain multiple workflow runs.
- The raw workbook audit found 0 duplicate review IDs. The 63 exact-text/source/date repeats are distinct review IDs/users, so they are retained rather than silently collapsed.

## Key limitations

- Public reviews are self-selected and overrepresent people motivated to post.
- The raw workbook has 1,611 rows and 1,480 eligible records, satisfying the 500+ collection target. Only a 110-row processed snapshot exists in this environment; the full 1,480-record workflow run is pending. Do not claim 500+ processed records.
- AI narratives and deterministic severity are exploratory, not human-validated measurements. Opportunity remains unscored in this snapshot because the required 90-day metric-impact and customer-side addressability dimensions are not independently established.
- The legacy Bias Analysis sheet reports 109 valid analyses while the corrected Valid-only view is 57 records. This reconciliation gap is shown, not hidden.
- The snapshot contains 39 Incomplete eligible records with unverified/missing quotes and 14 Excluded records. They are retained for audit but excluded from the corrected aggregate.
- The data does not contain verified 90-day booking histories or a returner/non-returner cohort.
- Reviews cannot establish causality, silent churn, or actual repeat behaviour.
- City, household type, acquisition source, and customer lifecycle coverage are incomplete.
- The quick-service exclusion is regex-based on Title + Review and may have false negatives/positives.

## Documentation

- `discovery-engine/INITIAL_INSPECTION_REPORT.md` - read-only inspection findings
- `discovery-engine/DASHBOARD_GUIDE.md` - dashboard operation and Google Sheets setup
- `discovery-engine/DATA_DICTIONARY.md` - field definitions and caveats
- `discovery-engine/METHOD_AND_LIMITATIONS.md` - method and research limitations
- `discovery-engine/WORKFLOW_GUIDE.md` - n8n workflow structure and validation
- `discovery-engine/AI_EVIDENCE_LOG.md` - AI usage and change evidence
- `discovery-engine/FINAL_AUDIT_REPORT.md` - final audit status and test results
- `discovery-engine/dashboard/README.md` - dashboard-specific quick reference

## Status

- Corrected Part 1 workflow built offline: 17 nodes, 12 connection groups, SHA-256 verified.
- JavaScript node tests: 9/9 passing.
- Python pipeline tests: 16/16 passing.
- Dashboard local fallback: static data pipeline verified; current candidate has not been browser-launched or AppTest-verified.
- Raw workbook and processed-snapshot audits: complete; derived `dashboard_*.csv` files generated.
- Dashboard live Google Sheets refresh: implemented, but not live-verified because no read-only service-account credentials were configured.
- Full 1,480-record n8n/Ollama run: pending; not executed in this offline environment.
- No live deployment has been performed; see git history for repository state.
