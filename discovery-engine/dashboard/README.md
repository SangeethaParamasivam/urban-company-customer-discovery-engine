# Urban Company Discovery Dashboard

This folder contains the Streamlit dashboard for the Urban Company Customer Discovery Engine.

The dashboard explores public customer feedback and AI-assisted labels. It is a discovery aid, not a retention scorecard or causal model.

## Run

Windows PowerShell (from the repository root):

```powershell
cd discovery-engine\dashboard
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m streamlit run app.py
```

macOS/Linux (from the repository root):

```bash
cd discovery-engine/dashboard
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m streamlit run app.py
```

Open `http://localhost:8501`. The first command creates the environment; do not run the `.venv` commands before creating it.

## Data sources

By default the dashboard prefers the privacy-reviewed derived files:

- `data/public/dashboard_evidence.csv`
- `data/public/dashboard_analysis.csv`
- `data/public/dashboard_bias.csv`
- `data/public/dashboard_metrics.csv`
- `data/public/dashboard_sources.csv`

If the derived evidence file is absent, it falls back to `data/public/evidence_log.csv` and enriches it in memory. If the aggregate/bias/metrics/sources files are absent, it derives them with `discovery-engine/scripts/enrichment.py`.

An optional **Refresh from Google Sheets** control reads these tabs with a read-only service account:

- `Analysis_Results`
- `Evidence_Log`
- `Bias_Analysis`

Local and live evidence are enriched with the same deterministic rules. Aggregate and bias views are always recomputed from that enriched evidence so the counts remain aligned. `Analysis_Results` is schema-checked and its row count is shown for diagnostics, but it is not used as the dashboard aggregate. If live access is not configured or fails, the dashboard falls back to local CSV and displays one concise configuration/error message in the sidebar. The dashboard does not read local raw-workbook totals into a live view; live raw/eligible totals are shown as unavailable because those values are not present in the three output tabs. The sidebar reports row counts loaded from each tab and the last successful refresh time. Empty `Analysis_Results` and `Bias_Analysis` tabs are accepted if their headers are present; `Evidence_Log` must contain at least one review row.

## Google Sheets setup

Read-only Google Sheets refresh requires:

1. A Google Cloud service account.
2. The Google Sheets API enabled for that project.
3. The spreadsheet shared with the service-account `client_email` as Viewer.
4. Credentials supplied through `discovery-engine/dashboard/.streamlit/secrets.toml`, `GOOGLE_SERVICE_ACCOUNT_JSON`, or `GOOGLE_APPLICATION_CREDENTIALS`.

Never commit the service-account JSON or Streamlit secrets.

Full setup and troubleshooting: `discovery-engine/DASHBOARD_GUIDE.md`.

## Dashboard sections

- **Overview**: evidence funnel and KPI cards, filtered theme/source mix, Valid sentiment, corrected-vs-legacy bias.
- **Problem landscape**: Valid-only aggregate subthemes with deterministic 0–4 severity. Opportunity remains unscored unless frequency, 90-day metric impact and customer-side addressability are independently supported.
- **Repeat-booking signals**: deterministic personal repeat signals and explicit negative future-reliance warnings; no LLM repeat labels or verified churn claims.
- **Voice of customer**: segment, quality, quote status, language, deterministic fields, legacy comparison, export.
- **Method and limitations**: funnel, sources, bias, quote integrity, field completeness, caveats.

The sidebar **Evidence quality** filter defaults to `Valid` only. Options are `Valid`, `Incomplete`, and `Excluded`. The corrected aggregate is always Valid-only and does not respond to sidebar filters.

The Overview also contains a separately labelled **Latest workflow smoke test** summary. Its counts (5 processed, 3 valid, 2 incomplete, 3 aggregate groups; Bias_Analysis: 3 valid records, all 3 negative) were transcribed from user-reported execution output. The row-level records, execution export, screenshot, and actual run timestamp were not included in this archive. Treat this as an unverified, user-reported run note, not independently audited evidence or a live Sheets pull. The sentiment split is among the 3 valid records only, not all 5 processed records.

## Files

```text
dashboard/
  app.py
  requirements.txt
  README.md
  data/
    public/
      evidence_log.csv
      analysis_results.csv
      dashboard_evidence.csv
      dashboard_analysis.csv
      dashboard_bias.csv
      dashboard_metrics.csv
      dashboard_sources.csv
```

The original unredacted CSVs under `data/` are excluded by `.gitignore` and must not be published.

## Current local snapshot

- Raw workbook: 1,611 rows; eligible: 1,480; earnings call: 2; quick service: 129.
- Processed snapshot: 110; eligible processed: 96; excluded: 14.
- Valid: 38; Incomplete: 58.
- Valid sentiment: 37 negative, 1 positive, 0 neutral.
- Valid repeat: 37 Unclear, 1 Negative stated future-reliance warning (not verified churn).
- Corrected aggregate: 9 Valid-only groups.
- EvidenceQuote integrity: 65 exact, 43 unverified, 2 `Not mentioned`.
- Duplicate review IDs: 0.
- Dashboard theme groups: 5; sources: 4 (from the corrected local snapshot metrics). The separate legacy `analysis_results.csv` contains 6 categories because it retains `Trust & Safety`; it is not the same grouping as the current Valid-only dashboard aggregate.
- Legacy Bias_Analysis: 109; corrected Valid-only view: 38.

## Limitations

- Public reviews are self-selected.
- The processed snapshot covers 110 of 1,480 eligible records; the full run is pending. Do not claim 500+ processed.
- AI labels and deterministic rules are not validated against a human-labelled golden set.
- No verified 90-day booking behaviour is available.
- Evidence Log and legacy Bias Analysis counts do not reconcile exactly; the dashboard shows the discrepancy.
- Only 65 of 110 local `EvidenceQuote` values are exact substrings of `ReviewText`; non-verbatim quotes must not be published without verification.
- The live `Bias_Analysis` tab was not accessed during the audit, so bias figures were not re-verified.
- Live Google Sheets refresh was not live-tested because no read-only credentials were configured.

See the project-level documentation for method, data dictionary, workflow, audit, and AI evidence details.


## Final-pass note
Figures above reflect the final evidence rules (field grounding and evidence-derived confidence). Browser launch was not verified in the packaging environment; the data layer is covered by Python tests (`TEST_REPORT.md`).
