# Dashboard Guide

## Purpose

The Streamlit dashboard in `discovery-engine/dashboard/` is an exploratory interface for the Urban Company review dataset. It shows review-level evidence, aggregate theme and subtheme counts, repeat-booking signals, and method limitations.

It is a discovery aid, not a retention measurement system.

## Requirements

- Python 3.12 or 3.13 recommended for this pinned dependency set. Do not use Python 3.15; pandas wheels/metadata may not yet support it.
- The pinned packages in `discovery-engine/dashboard/requirements.txt`.
- Optional: a Google Cloud service account with read-only access to the project spreadsheet for live refresh.

## Run locally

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

### Local CSV fallback

By default the dashboard prefers the derived files:

- `discovery-engine/dashboard/data/public/dashboard_evidence.csv`
- `discovery-engine/dashboard/data/public/dashboard_analysis.csv`
- `discovery-engine/dashboard/data/public/dashboard_bias.csv`
- `discovery-engine/dashboard/data/public/dashboard_metrics.csv`
- `discovery-engine/dashboard/data/public/dashboard_sources.csv`

If the derived evidence file is absent, it falls back to `evidence_log.csv` and enriches it in memory. If the derived aggregate/bias/metrics/sources files are absent, it derives them with the shared `enrichment.py` functions.

The **legacy local snapshot** contains 110 rows: 96 eligible, 38 marked Valid by offline enrichment, 58 Incomplete, and 14 Excluded. It is not the current n8n workflow output. The 1,611 raw / 1,480 eligible counts come from the offline audit and are not live Google Sheets fields. The full 1,480-record workflow run is pending. The snapshot is heavily skewed: 83/110 rows are 1-star, only 3/110 are 5-star, and its 38 Valid rows are 37 negative / 1 positive. Do not generalise its sentiment or top themes to all customers.

The legacy `analysis_results.csv` and the legacy Bias_Analysis figures remain available for comparison. The dashboard does not overwrite them.

### Live read-only Google Sheets refresh

When configured, the dashboard can read these tabs from the project spreadsheet:

| Tab | Expected columns | Use |
|---|---:|---|
| `Analysis_Results` | 16 | Schema-checked diagnostics; dashboard recomputes aggregate from Evidence_Log |
| `Evidence_Log` | 25 | Review-level evidence |
| `Bias_Analysis` | 7 | Legacy comparison only; corrected bias view is recomputed from Evidence_Log |

The sheet tab is `Evidence_Log` with an underscore. The n8n output node is named `Evidence-Log`.

The integration uses the scope:

```text
https://www.googleapis.com/auth/spreadsheets.readonly
```

It does not write to Google Sheets.

## Google Sheets setup

Use a service account rather than the n8n OAuth credential. Do not copy or reuse the n8n credential values.

1. Open Google Cloud Console and create or select a project.
2. Enable the Google Sheets API for that project.
3. Create a service account.
4. Create a JSON key for the service account.
5. Open the Urban Company spreadsheet and share it with the service account's `client_email` as **Viewer**.
6. Place the JSON key outside version control or add its contents to Streamlit secrets.
7. Start the dashboard and click **Refresh from Google Sheets**.

### Option A: Streamlit secrets

Create `discovery-engine/dashboard/.streamlit/secrets.toml`:

```toml
GOOGLE_SHEETS_SPREADSHEET_ID = "1azR57gJ_zqfgTLjOerVBDwvM_DdFanvltB5T-uFpgbM"

[gcp_service_account]
type = "service_account"
project_id = "your-project-id"
private_key_id = "your-private-key-id"
private_key = "-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
client_email = "dashboard-reader@your-project-id.iam.gserviceaccount.com"
client_id = "your-client-id"
auth_uri = "https://accounts.google.com/o/oauth2/auth"
token_uri = "https://oauth2.googleapis.com/token"
auth_provider_x509_cert_url = "https://www.googleapis.com/oauth2/v1/certs"
client_x509_cert_url = "https://www.googleapis.com/robot/v1/metadata/x509/dashboard-reader%40your-project-id.iam.gserviceaccount.com"
universe_domain = "googleapis.com"
```

The dashboard also reads the spreadsheet ID from the `GOOGLE_SHEETS_SPREADSHEET_ID` environment variable or the lower-case secret key `google_sheets_spreadsheet_id`. If neither is set, it uses the project spreadsheet ID already referenced by the workflow.

### Option B: Service-account JSON file

Set one of these environment variables before starting Streamlit:

```powershell
$env:GOOGLE_APPLICATION_CREDENTIALS = "C:\path\to\service-account.json"
$env:GOOGLE_SHEETS_SPREADSHEET_ID = "1azR57gJ_zqfgTLjOerVBDwvM_DdFanvltB5T-uFpgbM"
```

Or supply the JSON contents directly:

```powershell
$env:GOOGLE_SERVICE_ACCOUNT_JSON = '{"type":"service_account", ...}'
```

The dashboard also accepts a path in `GOOGLE_SERVICE_ACCOUNT_JSON`.

Service-account JSON files and local Streamlit secrets are ignored by `.gitignore`. Never commit them.

## Refresh behaviour

- The dashboard starts with the local public CSV files.
- **Refresh from Google Sheets** performs a fresh read-only fetch and replaces the current view only if all three tabs pass schema validation.
- The live read is cached in the Streamlit process until the next explicit refresh or process restart.
- The sidebar and the main source line show the current data source and the last successful refresh time.
- If credentials are missing, permissions fail, the API fails, the Evidence_Log tab has no review rows, or a required header/schema does not match, the dashboard shows an error and falls back to local CSV. Empty Analysis_Results and Bias_Analysis tabs are accepted when their headers are present.
- A failed refresh does not silently keep stale live data.
- Live `Evidence_Log` rows are deduplicated by `ReviewID`, keeping the last occurrence and then enriched with the shared deterministic rules. Live Incomplete/Excluded records are retained but excluded from the corrected aggregate.
- The corrected aggregate and bias view are recomputed from Valid records; live `Analysis_Results` is not trusted as the corrected aggregate.
- Live `Bias_Analysis` uses the last row as the legacy comparison.
- In live mode, raw/eligible funnel context is shown as unavailable because those fields are not present in the three output tabs.
- The workflow appends to output tabs. If the spreadsheet contains multiple runs without run identifiers, the deduplicated view is a best-effort latest view, not a guaranteed single-run snapshot.

## Sidebar filters

The **Evidence quality** filter defaults to `Valid` only. Options are `Valid`, `Incomplete`, and `Excluded`. Theme, source, sentiment, rating, and text-search filters apply within the selected quality set. The corrected aggregate is always Valid-only and does not respond to sidebar filters.

## Dashboard sections

### Overview

- Evidence funnel: raw 1,611 → eligible 1,480 → processed 110 → eligible processed 96 → Valid 38. The caption states that raw/eligible come from the offline audit and processed/valid from the 110-row snapshot.
- KPI cards: raw, eligible, processed, Valid, Incomplete, Excluded, subtheme groups, and current view.
- Review-level theme distribution after sidebar filters.
- Source mix.
- Valid-evidence sentiment and the corrected-vs-legacy bias comparison.
- The dashboard shows the discrepancy rather than reconciling it.

### Problem landscape

- Corrected Valid-only aggregate subtheme counts.
- Deterministic 0–4 severity. Opportunity is not scored unless frequency, 90-day metric impact and customer-side addressability are independently supported.
- Review-level records for the selected theme in the current filter view.
- Alias-normalised labels; 9 Valid-only groups remain.

### Repeat-booking signals

- Deterministic personal repeat-booking signals and explicit negative future-reliance warnings, not LLM labels or verified churn.
- Coverage of return reason, non-return signal, and alternative fields.
- Warning that no verified 90-day booking history or returner cohort exists.

### Voice of customer

- Newest matching reviews first.
- Segment, eligibility, quality, quote status, and language bucket.
- Original `ReviewText`.
- Grounded context fields, deterministic severity, and an explicit unscored opportunity status where evidence is insufficient.
- Legacy LLM fields shown side by side for comparison.
- Source review link when available.
- CSV export of the filtered review rows.

### Method and limitations

- Dataset snapshot and evidence funnel.
- Source coverage and corrected-vs-legacy bias.
- Quote-integrity scan.
- Field completeness.
- Known data-quality caveats, including the full-run-pending status and corrected duplicate/language counts.
- Validation approach.
- Scope statement.

The quote-integrity scan compares each `EvidenceQuote` with `ReviewText`. The snapshot has 65 exact quotes, 43 non-exact quotes, and 2 `Not mentioned` values. Only the 38 Valid records feed the corrected aggregate.

## Troubleshooting

### Refresh button is disabled

The dashboard reports that live access is not configured. Check that:

- A service-account secret or JSON path is set.
- The Google client packages are installed with `pip install -r requirements.txt`.
- The service-account JSON is valid.

### Permission denied

Share the spreadsheet with the service account's `client_email` as **Viewer**. Using an editor or owner role is not required.

### Spreadsheet or tab not found

Check:

- Spreadsheet ID.
- Tab names: `Analysis_Results`, `Evidence_Log`, `Bias_Analysis`.
- That the service account has access.

### Schema mismatch

The dashboard expects the exact column order and count recorded in `DATA_DICTIONARY.md`. If the workflow output changes, update the dashboard schema only after an explicit data-contract decision. The dashboard will not modify the sheet to fit its expectations.

### Google Sheets API is disabled

Enable the Google Sheets API in the Google Cloud project that owns the service account.

### Quota exceeded

Wait and retry later. The dashboard does not poll continuously.

### Local fallback data fails to load

Confirm the base snapshot exists:

```text
discovery-engine/dashboard/data/public/evidence_log.csv
```

The dashboard also looks for the derived files. If they are missing, it derives the aggregate, bias, metrics, and sources in memory:

```text
discovery-engine/dashboard/data/public/dashboard_evidence.csv
discovery-engine/dashboard/data/public/dashboard_analysis.csv
discovery-engine/dashboard/data/public/dashboard_bias.csv
discovery-engine/dashboard/data/public/dashboard_metrics.csv
discovery-engine/dashboard/data/public/dashboard_sources.csv
```

## Deployment note

Streamlit Community Cloud deployment was not performed or verified in this audit. If deployment is requested later:

- Add the same secrets through the deployment platform's secret manager.
- Do not commit secrets or unredacted CSVs.
- Set the main file path to `discovery-engine/dashboard/app.py`.
- Keep the service account read-only.


## Final-pass note
Valid/Incomplete counts and confidence shown in the dashboard follow the final evidence rules (see `METHOD_AND_LIMITATIONS.md`): exact quote, canonical taxonomy, and analytic fields supported by the review text (approximate rule-based check). Snapshot figures: 38 Valid, 58 Incomplete, 14 Excluded, 9 aggregate groups (110-row snapshot only). The dashboard has not been launched in a browser in this package's verification environment; see `TEST_REPORT.md`.
