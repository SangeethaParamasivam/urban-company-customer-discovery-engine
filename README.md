# Urban Company Customer Discovery Engine

An internal customer-research and insight-generation prototype for Urban Company's Consumer Growth and Product teams. It turns public customer feedback into an organised, quote-checkable view of recurring problems and customer-stated repeat-booking signals, and presents the result in a Streamlit dashboard.

> **Status and scope.** This is a Product Manager-built prototype. It is not an official Urban Company product, has not been approved or adopted by Urban Company, and is not deployed in production. Public reviews are qualitative evidence: the engine does not measure the 90-day repeat-booking rate and cannot prove actual customer retention without Urban Company's transaction-level booking data.

## Why it exists

Urban Company's strategic objective is to increase the share of customers who make another completed booking within 90 days of a completed booking (first completed booking in a month, core categories only; InstaHelp quick-service excluded; redos, warranty claims and refunded bookings do not count).

The Discovery Engine supports that objective indirectly. It helps PMs, Consumer Growth and Customer Research teams:

- Find recurring customer problems across app-store and review-site feedback.
- Keep every theme traceable to verbatim customer text.
- Separate explicit customer-stated return/non-return signals from generic dissatisfaction.
- Decide where to focus follow-up interviews, surveys and product experiments.

It does **not** estimate retention. A review saying "I booked again" is a customer-reported statement, not a transaction-verified booking. A warning such as "don't rely on Urban Company if you need an urgent service" is a stated risk, not verified churn.

## Intended users

- Product Managers
- Consumer Growth team
- Customer Research team
- Product and Business stakeholders

## Key capabilities

- **Feedback ingestion** from the `N8n-testdata` Google Sheet tab.
- **Cleaning and scope control**: normalise text, derive review IDs, remove duplicates, exclude earnings calls and InstaHelp/quick-service records, cap a run at 600 records.
- **LLM-assisted structuring** with a local Ollama `qwen2.5:3b` model (temperature 0).
- **Deterministic validation**: exact-quote checking, field grounding against the review text, canonical theme/sentiment checks, rule-based repeat and severity signals, alias normalisation, evidence-derived confidence.
- **Evidence Log** for every analysed review, including Incomplete records.
- **Valid-only aggregation** by Theme and Subtheme.
- **Five-section Streamlit dashboard**: Overview, Problem Landscape, Repeat-Booking Signals, Voice of Customer, Method & Limitations.
- **Read-only live refresh** from Google Sheets with a service account; otherwise a local CSV snapshot.

## Architecture

```text
Google Sheet "N8n-testdata" (input)
  -> Clean Reviews -> Remove Duplicates -> Filter InstaHelp -> Limit (600)
  -> Basic LLM Chain (Ollama qwen2.5:3b, temperature 0)
  -> Parse Analysis   (deterministic validation and rule-based corrections)
  -> Aggregate Results -> Google Sheet "Analysis_Results"  (16 cols, Valid only)
  -> Evidence Log      -> Google Sheet "Evidence_Log"      (25 cols, every analysed review)
  -> Bias Analysis     -> Google Sheet "Bias_Analysis"     (7 cols, Valid only)

Streamlit dashboard (read-only): local CSV snapshot by default, optional Google Sheets refresh.
```

The model only proposes. Quote verification, field grounding, taxonomy reconciliation, repeat/non-return signals, severity and confidence are computed by deterministic code in `Parse Analysis`, mirrored in `scripts/discovery_rules.py` so the offline pipeline and the dashboard apply identical rules.

## Technology stack

| Layer | Technology |
|---|---|
| Workflow orchestration | n8n (15-node workflow JSON) |
| Language model | Ollama `qwen2.5:3b`, temperature 0, 8192 context |
| Workflow code nodes | JavaScript |
| Data processing and tests | Python (pandas) |
| Dashboard | Streamlit, Plotly, pandas |
| Storage | Google Sheets (input and output tabs); local CSV snapshot |
| Optional live refresh | Google Sheets API via read-only service account |

## Project structure

```text
README.md  USER_GUIDE.md  IMPLEMENTATION_NOTE.md  TEST_REPORT.md  SUBMISSION_CHECKLIST.md
FINAL_PROTECTED_STRUCTURE_VERIFICATION.md  CANDIDATE_CORRECTION_LOG.md  DASHBOARD_FIX_CHANGELOG.md
audit/                          Earlier correction-stage reports and the protected baseline used by the verifier
discovery-engine/
  workflows/                    n8n workflow JSON, src/*.js Code-node sources, prompt.txt, tests/, build script, archive/
  scripts/                      discovery_rules.py, enrichment.py, build_dashboard_data.py, audit_raw_dataset.py, verify_protected_structures.py
  dashboard/                    Streamlit app, requirements.txt, data/public/*.csv (snapshot + derived datasets)
  sample_input/                 8 real reviews in the input-tab format for a safe test run
  data/audit/                   HISTORICAL raw-workbook audit outputs (workbook not included; see LEGACY_README.md)
  tests/                        Python tests
  *.md                          METHOD_AND_LIMITATIONS, AI_EVIDENCE_LOG, DATA_DICTIONARY, WORKFLOW_GUIDE, DASHBOARD_GUIDE, RUN_READINESS_CHECKLIST
```

## Setup and launch

### 1. Run the offline tests

Requires Python 3.12/3.13 with `pandas`, and Node.js 18+.

```bash
cd discovery-engine
python -m unittest discover -s tests -v
node workflows/tests/test_workflow_nodes.js
python scripts/verify_protected_structures.py
```

### 2. Launch the dashboard on the local CSV snapshot (no credentials)

```powershell
cd discovery-engine\dashboard
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m streamlit run app.py
```

```bash
# macOS / Linux
cd discovery-engine/dashboard
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m streamlit run app.py
```

Open `http://localhost:8501`. The dashboard reads the committed local snapshot by default. To rebuild the derived CSVs after changing `dashboard/data/public/evidence_log.csv`:

```bash
python discovery-engine/scripts/build_dashboard_data.py
```

Then restart or rerun the app. Set `UC_DATA_DIR` to point the app at another data folder. The dashboard does not auto-refresh; local data reloads when the app reruns, and Google Sheets data reloads only via the sidebar **Refresh from Google Sheets** button.

### 3. Run the workflow in n8n

Full instructions, sheet headers, credential setup and sample input are in [`USER_GUIDE.md`](USER_GUIDE.md). In short:

1. Import `discovery-engine/workflows/Urban Company Customer Discovery Engine FINAL - PART 1 COMPLETE.json`.
2. Create your own copy of the spreadsheet with the four tabs and exact headers listed in the user guide; load `sample_input/n8n_testdata_sample_8_real_reviews.csv` into `N8n-testdata`.
3. Re-select the Google Sheets credential on the four Sheets nodes and point each at your copy.
4. Create an Ollama credential and run `ollama pull qwen2.5:3b`.
5. Execute manually. Output nodes **append**; back up or clear output tabs between runs.

## Credentials and configuration

Nothing secret is stored in this repository. Create credentials in your own environment.

| Where | Item | Notes |
|---|---|---|
| n8n | *Google Sheets OAuth2 API* | Create in your own n8n; never commit tokens |
| n8n | *Ollama API* | Base URL reachable from n8n; model `qwen2.5:3b` |
| Dashboard (optional live refresh) | `GOOGLE_SHEETS_SPREADSHEET_ID`; one of `gcp_service_account` (in `.streamlit/secrets.toml`), `GOOGLE_SERVICE_ACCOUNT_JSON`, `GOOGLE_APPLICATION_CREDENTIALS` | Read-only service account; secrets files are git-ignored |
| Dashboard | `UC_DATA_DIR` (optional) | Folder holding the CSV files |

## Input data format

Input tab `N8n-testdata`; columns read by `Clean Reviews`: `Title`, `Review`, `Review URL`, `Rating`, `Source`, `Date` (optional `Review ID`). Review ID is taken from `Review URL` (`reviewId=` parameter) when present, otherwise a stable hash. Earnings-call rows, InstaHelp/quick-service reviews and duplicate IDs are removed; at most 600 records reach the model per run.

## Evidence and validation (summary)

- **Exact quotes:** `EvidenceQuote` must be an exact substring of the original review; otherwise the record is Incomplete and the quote is not shown as verified.
- **Field grounding:** analytic fields are kept only when their content concepts are supported by the review text. Unsupported values become `Not mentioned`; two or more unsupported fields make the record Incomplete. This is approximate rule-based validation, not human or semantic validation, and needs spot-checking.
- **Confidence:** derived from validated evidence only (Low = not Valid; High = no rejected fields and at least two grounded fields; otherwise Medium). The model's own label is ignored.
- **Severity:** deterministic 0–4 with negation handling.
- **Repeat signals:** conservative first-person rules; generic dissatisfaction is not a non-return signal.
- **Only Valid records** feed `Analysis_Results` and the corrected bias view. Incomplete records stay visible in `Evidence_Log`.

## Current local snapshot

The following figures come from a **110-row local snapshot** (an earlier model run re-validated with the final rules). They are not a live Google Sheets read and not the full raw dataset.

| Item | Value |
|---|---:|
| Processed snapshot rows | 110 |
| Eligible processed rows | 96 |
| Valid / Incomplete / Excluded | 38 / 58 / 14 |
| Valid-only aggregate groups | 9 (6 themes) |
| Quote integrity (verified / unverified / missing) | 65 / 43 / 2 |
| Valid sentiment (negative / positive / neutral) | 37 / 1 / 0 |
| Valid repeat signals (Unclear / Negative / Positive / Mixed) | 37 / 1 / 0 / 0 |
| Valid severity (0 / 1 / 2 / 3 / 4) | 10 / 1 / 4 / 17 / 6 |

The historical raw-workbook audit (workbook **not included**) reported 1,611 collected records and 1,480 eligible customer-feedback records. The full 1,480-record workflow run has **not** been executed. The snapshot is heavily skewed to 1-star reviews, so it is not representative of the customer population.

## Known limitations

- No live n8n, Google Sheets or Ollama execution is part of this repository; verification is offline where stated (see `TEST_REPORT.md`).
- No public workflow deployment exists.
- Heuristic grounding, severity, repeat and taxonomy rules need blind human validation; the golden-set template is unlabelled.
- Opportunity is intentionally unscored.
- Raw-workbook audit files under `data/audit/` are historical and cannot be regenerated here.
- Live Google Sheets rows can differ from the local snapshot; appended output rows are not unique reviews, and live dedupe keeps the last row per `ReviewID` (row order, not timestamp).

## Documentation

- [`USER_GUIDE.md`](USER_GUIDE.md) — product overview, operating instructions, dashboard sections, data lifecycle, interpretation and troubleshooting.
- [`IMPLEMENTATION_NOTE.md`](IMPLEMENTATION_NOTE.md) — what the final completion pass changed and preserved.
- [`METHOD_AND_LIMITATIONS.md`](discovery-engine/METHOD_AND_LIMITATIONS.md) — method, evidence boundaries and caveats.
- [`DATA_DICTIONARY.md`](discovery-engine/DATA_DICTIONARY.md) — every column and derived field.
- [`AI_EVIDENCE_LOG.md`](discovery-engine/AI_EVIDENCE_LOG.md) — model vs rule-based vs validated, and what remains unverified.
- [`TEST_REPORT.md`](TEST_REPORT.md) — what was executed and what was not.
- [`SUBMISSION_CHECKLIST.md`](SUBMISSION_CHECKLIST.md) — handover status.
- [`discovery-engine/WORKFLOW_GUIDE.md`](discovery-engine/WORKFLOW_GUIDE.md), [`discovery-engine/DASHBOARD_GUIDE.md`](discovery-engine/DASHBOARD_GUIDE.md), [`discovery-engine/RUN_READINESS_CHECKLIST.md`](discovery-engine/RUN_READINESS_CHECKLIST.md) — technical runbooks.
