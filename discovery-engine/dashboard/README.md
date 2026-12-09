# Urban Company Discovery Dashboard

Streamlit dashboard for the Urban Company Customer Discovery Engine. It explores public customer feedback and
AI-assisted labels. It is a discovery aid, not a retention scorecard or causal model.

The dashboard is self-contained: it reads the bundled CSVs in `data/public/`, resolves all paths relative to
`app.py`, and needs no API keys or credentials.

## Run locally

From the repository root:

```bash
cd discovery-engine/dashboard
python -m venv .venv
source .venv/bin/activate            # Windows: .\.venv\Scripts\activate
python -m pip install -r requirements.txt
python -m streamlit run app.py       # http://localhost:8501
```

Create the environment first; on Windows the interpreter is `.venv\Scripts\python.exe`.

## Deploy to Streamlit Community Cloud

`requirements.txt` sits next to `app.py`, so Streamlit Cloud installs it automatically. No secrets are required.

1. Commit and push this project to GitHub (only with the repository owner's approval).
2. Go to <https://share.streamlit.io/> → **Create app** → **Yup, I have an app**.
3. Choose the repository and branch.
4. Set **Main file path** to `discovery-engine/dashboard/app.py`.
5. **Advanced settings** → Python **3.12**; leave Secrets empty.
6. **Deploy**. The public URL will look like
   `https://<owner>-<repo>-<app-path>-<hash>.streamlit.app`.

Do not claim a public URL until the deployment actually completes. This workspace has no GitHub remote or
Streamlit Cloud credentials, so deployment must be performed manually with the steps above.

## Final dataset

All figures below are generated from `discovery-engine/data/audit/opencode_full/checkpoint_final.jsonl`
(1,480 records, 0 parse failures, 0 duplicate Review IDs).

| Item | Value |
|---|---:|
| Eligible reviews analysed | 1,480 |
| Final Valid records | 1,309 |
| Final Incomplete records | 171 |
| Customer themes | 9 |
| Subtheme groups | 27 |
| Exact evidence quotes | 1,406 |
| Empty quotes (all Incomplete) | 74 |
| Valid sentiment | 797 Positive · 419 Negative · 93 Mixed/neutral |

### Analysis method, per record

| Provenance | Records |
|---|---:|
| `opencode/deepseek-v4.1-flash-free` | 72 |
| `opencode/iceman-free` | 30 |
| `opencode/hy4-flash-free` | 2 |
| `opencode/big-pickle` | 1 |
| `human-review-ai-assisted` | 265 |
| `rulebased-v1` | 1,110 |
| **Total** | **1,480** |

370 reviews received individual LLM analysis (105 initially Valid, 265 initially Incomplete). All 265 flagged
records then went through an AI-assisted secondary evidence review against deterministic evidence patterns:
94 were corrected to Valid and 171 remain Incomplete with a specific recorded reason. Secondary review is a
subset of the original 370 and is **not** a new LLM analysis. The remaining 1,110 reviews were classified by the
deterministic rule-based pass and have not received individual LLM analysis. Do not describe 1,480 as 1,480
individual LLM analyses.

## Data sources

The dashboard prefers the privacy-reviewed derived files:

- `data/public/dashboard_evidence.csv` (all 1,480 records with quality status and method)
- `data/public/dashboard_analysis.csv` (Valid-only aggregate)
- `data/public/dashboard_bias.csv`
- `data/public/dashboard_metrics.csv`
- `data/public/dashboard_sources.csv`
- `data/public/dashboard_provenance.csv` (per-review analysis model and method)

If the derived evidence file is absent, the app falls back to `data/public/evidence_log.csv` and enriches it in
memory. Aggregate, bias, metrics and source views are recomputed from the same enriched evidence so counts stay
aligned. `UC_DATA_DIR` can point the app at a different data folder; the default is relative to `app.py`.

## Optional live Google Sheets refresh

Read-only refresh requires a Google Cloud service account, the Sheets API enabled, the spreadsheet shared with
the service-account `client_email` as Viewer, and credentials via
`discovery-engine/dashboard/.streamlit/secrets.toml`, `GOOGLE_SERVICE_ACCOUNT_JSON`, or
`GOOGLE_APPLICATION_CREDENTIALS`. Never commit the service-account JSON or Streamlit secrets. If live access is
not configured or fails, the dashboard uses the bundled CSVs and shows one concise status message.

Tabs read live: `Analysis_Results`, `Evidence_Log`, `Bias_Analysis`. The fetcher schema-checks all three and
deduplicates `Evidence_Log` by ReviewID (last occurrence).

## Dashboard sections

- **Overview**: headline KPIs (1,480 reviews · 1,309 Valid · 9 themes · 27 subtheme groups), processing mix,
  filtered theme distribution, source mix and sentiment.
- **Problem landscape**: Valid-only aggregate subthemes with deterministic 0–4 severity. Opportunity stays
  unscored unless frequency, 90-day metric impact and customer-side addressability are independently supported.
- **Repeat-booking signals**: deterministic customer-stated signals and explicit negative future-reliance
  warnings; no verified churn claims.
- **Voice of customer**: quote verification, deterministic fields, legacy comparison, filtered export.
- **Method & evidence quality**: the full processing-stage table, per-record provenance, source coverage,
  corrected-vs-legacy bias, quote integrity, field completeness and limitations.

The sidebar **Evidence quality** filter defaults to `Valid` only (`Valid`, `Incomplete`, `Excluded`). The
corrected aggregate is always Valid-only and does not respond to sidebar filters.

## Limitations

- Public reviews are self-selected and cannot establish actual 90-day retention or completed-booking behaviour.
- 1,110 records are rule-based classifications, not individual LLM analyses.
- The 265 secondary reviews are AI-assisted against deterministic patterns, not independent human adjudication.
  The 171 unresolved records keep their uncertainty; they were not force-labelled to clear a count.
- AI labels and deterministic rules have not been validated against a human-labelled gold standard.
- 74 Incomplete records have no usable verbatim quote; all are excluded from Valid-only aggregates.
- Live Google Sheets refresh and the n8n workflow were not executed in this environment.
- The dashboard is not deployed; use the deployment steps above and verify the public URL after publishing.

See the project-level `README.md`, `METHOD_AND_LIMITATIONS.md`, `DASHBOARD_GUIDE.md`, and
`data/audit/opencode_full/HUMAN_REVIEW_265_COMPLETION_REPORT.md` for method and audit detail.
