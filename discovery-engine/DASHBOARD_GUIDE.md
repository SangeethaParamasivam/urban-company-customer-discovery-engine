# Dashboard Guide

## Live dashboard access

- **Public Streamlit dashboard (V1):** https://urban-company-customer-discovery-engine-mavjowaezgksqqz4huc2yr.streamlit.app/
- **GitHub repository:** https://github.com/SangeethaParamasivam/urban-company-customer-discovery-engine
- **Development branch:** `sheets-live-refresh` (published V1 on `v1-final` is untouched)

The dashboard is an exploratory discovery aid for the Urban Company review dataset, not a retention measurement system. It contains five sections: Overview, Problem landscape, Repeat-booking signals, Voice of customer, and Method & evidence quality.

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

The **local dataset** covers all 1,480 eligible reviews: **1,309 Valid, 171 Incomplete, 0 Excluded** (final state, 9 December 2026). It was rendered from the final checkpoint (`data/audit/opencode_full/checkpoint_final.jsonl`) — 370 original individual LLM analyses by the OpenCode runner (before its free-model quota was exhausted), of which 265 were re-examined in an AI-assisted secondary evidence review (94 corrected to Valid, 171 still Incomplete), plus 1,110 records classified by the documented deterministic rule-based pass (`scripts/rule_based_analysis.mjs`) and still awaiting individual LLM analysis. The per-review method is in `dashboard/data/public/dashboard_provenance.csv` and is shown on each review card and in the KPI cards.

The 1,611 raw / 1,480 eligible counts come from the offline workbook audit and are not live Google Sheets fields. The n8n workflow itself was not re-executed. 947 of the 1,309 Valid records are `Other / General Experience` — reviews with no specific evidence for any canonical subtheme — so do not present that bucket as a discovered theme.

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
GOOGLE_SHEETS_SPREADSHEET_ID = "<YOUR_SPREADSHEET_ID>"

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

The dashboard also reads the spreadsheet ID from the `GOOGLE_SHEETS_SPREADSHEET_ID` environment variable or the lower-case secret key `google_sheets_spreadsheet_id`. There is no hardcoded fallback: the development spreadsheet ID is not published, so live refresh requires you to set one of these keys. The bundled CSV snapshot needs no configuration.

### Option B: Service-account JSON file

Set one of these environment variables before starting Streamlit:

```powershell
$env:GOOGLE_APPLICATION_CREDENTIALS = "C:\path\to\service-account.json"
$env:GOOGLE_SHEETS_SPREADSHEET_ID = "<YOUR_SPREADSHEET_ID>"
```

Or supply the JSON contents directly:

```powershell
$env:GOOGLE_SERVICE_ACCOUNT_JSON = '{"type":"service_account", ...}'
```

The dashboard also accepts a path in `GOOGLE_SERVICE_ACCOUNT_JSON`.

Service-account JSON files and local Streamlit secrets are ignored by `.gitignore`. Never commit them.

## Updated dashboard refresh procedure (manual, not automatic polling)

Follow these steps in order. Refresh is **manual**; the dashboard never polls Google Sheets on its own.

1. Run the n8n workflow to process reviews and **append** results to the existing Google Sheets workbook (tabs `Evidence_Log`, `Analysis_Results`, `Bias_Analysis`). Clear or back up output tabs first if re-running, because the nodes append.
2. Confirm that all three worksheet tabs contain the expected updated data and that headers/order match the schema (25 / 16 / 7 columns).
3. Open the deployed Streamlit dashboard (or run it locally).
4. In the sidebar, click **Refresh from Google Sheets** (enabled only when read-only credentials are configured).
5. Verify the source indicator confirms Google Sheets data is being used: the source pill reads "Google Sheets (read-only)", the sidebar shows "Live refresh successful: ...", and the row-count caption lists `Evidence_Log`, `Analysis_Results`, `Bias_Analysis`.
6. Check all five sections — Overview, Problem landscape, Repeat-booking signals, Voice of customer, and Method & evidence quality.
7. Confirm that KPIs, charts, tables, theme summaries, evidence views, and processing/provenance displays reflect the refreshed data. Note that raw/eligible funnel counts show as "—" in live mode because those fields are not present in the three output tabs.
8. If refresh fails, the sidebar shows a red error plus a **Technical error** expander; the dashboard keeps the local CSV data. Click **Use local CSV fallback** or restart the app to return to local CSV mode.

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

- Evidence funnel: raw 1,611 → eligible 1,480 → processed 1,480 → eligible processed 1,480 → Valid 1,309. The caption separates offline-audit raw/eligible counts from the rendered analysis counts.
- KPI cards: raw collected, eligible input reviews, individually analysed (with the LLM / rule-based / pending split), Valid, Incomplete, Excluded, subtheme groups, and current view.
- Review-level theme distribution after sidebar filters.
- Source mix.
- Valid-evidence sentiment and the corrected-vs-legacy bias comparison.
- The dashboard shows the discrepancy rather than reconciling it.

### Problem landscape

- Corrected Valid-only aggregate subtheme counts.
- Deterministic 0–4 severity. Opportunity is not scored unless frequency, 90-day metric impact and customer-side addressability are independently supported.
- Review-level records for the selected theme in the current filter view.
- Alias-normalised labels; 27 Valid-only subtheme groups remain across 9 themes (current final integrated snapshot).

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

The quote-integrity scan compares each `EvidenceQuote` with `ReviewText`. The current dataset has 1,406 exact quotes, 0 non-exact quotes, and 74 `Not mentioned` values (all Incomplete records, left unresolved by the secondary review). Only the 1,309 Valid records feed the corrected aggregate. Quote-relevance failures and free-form subtheme uncertainty are carried in `HumanReviewFlag`, which the dashboard quality proxy uses to mark records Incomplete.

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

## Live refresh verification

### Test without Google credentials

1. Make sure no `.streamlit/secrets.toml` exists and no `GOOGLE_*` environment variables are set.
2. Start the dashboard: `streamlit run app.py`.
3. The sidebar shows "Not configured. Add a read-only service account and spreadsheet ID to enable live refresh."
4. The **Refresh from Google Sheets** button is disabled.
5. The dashboard loads the local CSV snapshot and shows "Local CSV snapshot. Live refresh has not been used in this session."

### Test with valid credentials

1. Create `discovery-engine/dashboard/.streamlit/secrets.toml` using the exact structure in Option A above, or set the environment variables in Option B.
2. Share the spreadsheet with the service account `client_email` as **Viewer**.
3. Start the dashboard. The sidebar shows "Read-only service account configured." and the button is enabled.
4. Click **Refresh from Google Sheets**.
5. On success the sidebar shows a green success message (`Live refresh successful: ...`) and the source pill changes to "Google Sheets (read-only)" with a row-count caption.
6. On failure the sidebar shows a red error and a **Technical error** expander with details; the dashboard keeps the local CSV data.

### Confirming live spreadsheet data

- The sidebar status card shows "Google Sheets (read-only)" and the last successful refresh time.
- The sidebar caption shows `Rows loaded — Evidence_Log: ..., Analysis_Results: ..., Bias_Analysis: ...`.
- The hero/source line at the top of the page shows the live source pill.
- Raw/eligible funnel counts show as "—" in live mode because those fields are not present in the three output tabs.

### Returning to the local CSV fallback

- Click **Use local CSV fallback** in the sidebar (only visible after a live attempt), or restart the app without credentials.
- The source pill returns to "Local derived CSV" or "Local CSV fallback".
- No data is written to Google Sheets at any point; the scope is `https://www.googleapis.com/auth/spreadsheets.readonly`.

### Security precautions

- Never commit `.streamlit/secrets.toml`, service-account JSON files, or private keys. They are listed in `.gitignore`.
- Never paste a private key into chat, issues, or pull requests.
- Use a dedicated read-only service account; do not reuse the n8n OAuth credential.
- Share the spreadsheet with the service account as **Viewer** only.
- Rotate the key if it is ever exposed; delete the old key in Google Cloud Console.

## Deployment note

Streamlit Community Cloud deployment was not performed or verified in this audit. If deployment is requested later:

- Add the same secrets through the deployment platform's secret manager.
- Do not commit secrets or unredacted CSVs.
- Set the main file path to `discovery-engine/dashboard/app.py`.
- Keep the service account read-only.


## Data limitations and evidence transparency

- Do not claim that every review was individually analysed by an LLM. Of the 1,480 eligible reviews, 370 received individual LLM analysis (105 initially Valid, 265 flagged Incomplete), 265 of those were re-examined in an AI-assisted secondary evidence review (94 corrected to Valid, 171 still Incomplete), and 1,110 were classified by the deterministic rule-based pass and have not received individual LLM analysis. The per-review method is recorded in `dashboard/data/public/dashboard_provenance.csv` and shown in the dashboard.
- Distinguish semantic analysis (LLM proposals) from rule-based screening (deterministic validation, severity, repeat signals, field grounding, confidence). The LLM proposes; code validates. Unsupported fields become `Not mentioned` and records become Incomplete rather than being silently accepted.
- Public reviews reveal experience signals but do not verify actual 90-day repeat-booking behaviour. A review saying "I booked again" is a customer-reported statement, never a transaction-verified booking. A warning such as "Don't rely on Urban Company if you need a service urgently" is a stated risk, not verified churn.
- Avoid causal claims unsupported by the data: severity and repeat signals are conservative triage signals, not validated prioritisation; opportunity is not numerically scored.
- The dashboard shows corrected-vs-legacy discrepancies (e.g. 1,309 Valid vs the legacy Bias_Analysis total) rather than silently reconciling them.
- 947 of the 1,309 Valid records are `Other / General Experience` (no specific evidence for any canonical subtheme). Treat that bucket as "no specific theme found", not as a discovered theme.

## Final-pass note
Valid/Incomplete counts and confidence shown in the dashboard follow the offline evidence rules (see `METHOD_AND_LIMITATIONS.md`): exact quote, canonical taxonomy, supported analytic fields, and a blank `HumanReviewFlag`. New n8n output places recognised-subtheme quote relevance failures and free-form subtheme uncertainty into that flag. The dashboard's local historical CSV snapshot cannot recreate the current JavaScript parser's full semantic quote check; live Google Sheets refresh reads the fixed sheet fields and uses the flag as the handoff. Current figures: 1,309 Valid, 171 Incomplete, 0 Excluded, 27 subtheme groups across 9 themes (all 1,480 eligible reviews). The app was verified with `streamlit.testing.v1.AppTest` (no exceptions) and served HTTP 200 on a local port on 8 December 2026; see `TEST_REPORT.md` and `AUDIT_RECONCILIATION_2026-12-08.md`.


## AI-quality interpretation note (2026-12-04)

The dashboard visualises the included 1,480-row analysis dataset; it does not display live-model benchmark accuracy. A separate 50-review draft benchmark and retrospective comparison are stored under `golden_set/` and `data/audit/`. That comparison reports 62% theme, 36% subtheme, 94% sentiment and 54% exact quote matches against assistant-authored labels. It is not a live inference result and is not a certified human gold standard. See the root `TEST_REPORT.md` and `METHOD_AND_LIMITATIONS.md`.
