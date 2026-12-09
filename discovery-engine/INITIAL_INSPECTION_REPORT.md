> **Historical document.** Written during an earlier correction stage. Figures such as 57 Valid / 39 Incomplete / 12 groups are superseded by the final results
> (110-row snapshot: 38 Valid, 58 Incomplete, 14 Excluded, 9 aggregate groups). See `README.md` and `IMPLEMENTATION_NOTE.md` for current status.

# Initial Inspection Report

Inspection date: 2026-12-02
Project root: `<project-root>`
Relevant project directory: `discovery-engine/`
Mode: read-only inspection. No workflow, spreadsheet, research data, or credential was modified during inspection.

> This report records the pre-implementation state. It is retained for change history. See `FINAL_AUDIT_REPORT.md` for the corrected Part 1 workflow, offline raw-data audit, derived dashboard data, test results, and remaining caveats. The prior “final” workflow hash listed below was superseded by the corrected Part 1 workflow (`7079E034BA52E98928BAF1E97264F9930AD290FD05681884D2C09B249F4702BA`).

## Repository files found

- `.gitignore`
- `discovery-engine/dashboard/app.py`
- `discovery-engine/dashboard/README.md`
- `discovery-engine/dashboard/requirements.txt`
- `discovery-engine/dashboard/data/evidence_log.csv`
- `discovery-engine/dashboard/data/analysis_results.csv`
- `discovery-engine/dashboard/data/public/evidence_log.csv`
- `discovery-engine/dashboard/data/public/analysis_results.csv`
- `discovery-engine/workflows/Urban Company Customer Discovery Engine FINAL(Dec 1 at 20_19_33) (1).json`
- `discovery-engine/workflows/Urban Company Customer Discovery Engine REVISED.json`
- `discovery-engine/workflows/Urban Company Customer Discovery Engine REVISED v2.json`
- `discovery-engine/workflows/Urban Company Customer Discovery Engine FINAL.json`
- Five correction/audit documents in `discovery-engine/workflows/`

No existing `.streamlit/` directory or local Streamlit secrets file was found.

## Workflow files

| File | SHA-256 |
|---|---|
| Original backup | `892E9772CE941DBF1A47D1B2736B1B162518B020D2DF0F32CD0D8A2610ECF923` |
| Revised v1 | `F07D04DF3C5830C98AF068EEC8368B915CB874ED7DFF3ABC1D8BB491724BCA8F` |
| Revised v2 | `D5D95638181278D9D439D2968883814026EA31F789EC749997154CA68B05DE54` |
| Final | `49C891CDE9E8876EB44CA70AC19F2607026CB2F16FB894A595DADA7E7A14B0C0` |

Final workflow: `Urban Company Customer Discovery Engine FINAL`
- 17 nodes
- 12 connection groups
- 5 Code nodes
- JSON parses successfully
- No nodes, connections, positions, or Google Sheets parameters were changed during this inspection

## Final workflow nodes

| Node | Type | ID |
|---|---|---|
| Sample Reviews | `n8n-nodes-base.set` | `febeff0f-e185-4c6f-a3b6-8b18de7d3d82` |
| When clicking "Execute workflow" | `n8n-nodes-base.manualTrigger` | `dafa7737-b419-4395-b3b6-43708005d095` |
| Clean Reviews | `n8n-nodes-base.code` | `d0e05df5-766c-4838-9fb8-e7694af817ed` |
| Get row(s) in sheet | `n8n-nodes-base.googleSheets` | `72d5ef3e-49ac-4df9-8ede-afd2935df0eb` |
| Remove Duplicates | `n8n-nodes-base.removeDuplicates` | `9f7c2502-c288-4143-9a68-54aa4399d965` |
| Parse Analysis | `n8n-nodes-base.code` | `904b4119-d05f-48a8-b549-d8bc97c5a1c9` |
| Aggregate Results | `n8n-nodes-base.code` | `9e2548a7-4221-4ba8-a474-abe814986e58` |
| Evidence Log | `n8n-nodes-base.code` | `128e7489-957f-4d8c-95b1-eef7fb26459b` |
| Analysis_Results | `n8n-nodes-base.googleSheets` | `7c6fa8da-9de1-44ad-b1af-ed131dbb5fb6` |
| Evidence-Log | `n8n-nodes-base.googleSheets` | `e37973e6-a744-4341-b0a2-a3a4fb097e35` |
| Bias Analysis | `n8n-nodes-base.code` | `580c328d-9d40-434d-9f6f-fff34c66b980` |
| Bias_Analysis | `n8n-nodes-base.googleSheets` | `7452b8b8-b263-4dd2-9871-ecce2278e6fb` |
| Sample Reviews1 | `n8n-nodes-base.set` | `364c169c-38d5-4a62-8b8b-c67e514754e4` |
| Ollama Chat Model | `@n8n/n8n-nodes-langchain.lmChatOllama` | `190084ef-7745-400b-8e6b-902e7f8cb8a1` |
| Basic LLM Chain | `@n8n/n8n-nodes-langchain.chainLlm` | `cc5df01c-d657-4b39-a562-adc40aa9b558` |
| Limit | `n8n-nodes-base.limit` | `cea2cd7e-7c77-43c0-99ad-1cd57e0dc354` |
| Filter InstaHelp | `n8n-nodes-base.filter` | `2a7d42ff-55d0-48d5-a393-2d4d8dddab19` |

## Google Sheets configuration

Spreadsheet ID: `<YOUR_SPREADSHEET_ID>` (the development identifier is not published; see `workflows/public/README.md`)
Credential reference: `googleSheetsOAuth2Api`

| Purpose | Tab | GID | Columns |
|---|---|---|---|
| Input | `N8n-testdata` | `1698001478` | Not part of dashboard refresh |
| Dashboard aggregate | `Analysis_Results` | `1337009349` | 16 |
| Dashboard evidence | `Evidence_Log` | `1976176057` | 25 |
| Dashboard bias summary | `Bias_Analysis` | `323234519` | 7 |

The dashboard sheet tab is `Evidence_Log` (underscore), while the n8n output node is named `Evidence-Log`.

`Analysis_Results` live columns:
`Theme`, `Subtheme`, `Mentions`, `NegativeMentions`, `PositiveMentions`, `NeutralMentions`, `AverageSeverity`, `ThemePriorityScore`, `CustomerNeeds`, `CustomerExpectations`, `PainPoints`, `UnmetNeeds`, `ReturnBookingSignals`, `Alternatives`, `SampleQuotes`, `AverageOpportunityScore`

`Evidence_Log` live columns:
`ReviewID`, `ReviewText`, `Source`, `Date`, `ReviewURL`, `Rating`, `Theme`, `Subtheme`, `Sentiment`, `CustomerNeed`, `Expectation`, `Trigger`, `PainPoint`, `Experience`, `RepeatBookingImpact`, `RepeatBookingReason`, `NonReturnSignal`, `ReturnBehaviour`, `Alternative`, `UnmetNeed`, `SegmentContext`, `OpportunityScore`, `EvidenceQuote`, `Confidence`, `HumanReviewFlag`

`Bias_Analysis` live columns:
`TotalAnalyzedReviews`, `NegativeReviews`, `PositiveReviews`, `NeutralReviews`, `SentimentDistribution`, `BiasObservation`, `ValidationMethod`

No credential values were read, printed, or copied.

## Local data files

| File | Rows | Columns | SHA-256 |
|---|---:|---:|---|
| `dashboard/data/evidence_log.csv` | 110 | 25 | `4cbe7cc43213d97fd4e254572afed8f231c6fdbe267301a4cac026b397e0ee9a` |
| `dashboard/data/analysis_results.csv` | 33 | 9 | `e9319ae653a970fee32a29f4338a6bf9e088e3ad121165387913ae3640beac13` |
| `dashboard/data/public/evidence_log.csv` | 110 | 25 | `7a4cfc731fe38acadf151606a1893eea7d3e6afd39b1062cc92e2ef2d8c169ce` |
| `dashboard/data/public/analysis_results.csv` | 33 | 9 | `e9319ae653a970fee32a29f4338a6bf9e088e3ad121165387913ae3640beac13` |

Local aggregate CSV columns:
`Theme`, `Subtheme`, `Mentions`, `NegativeMentions`, `PositiveMentions`, `NeutralMentions`, `AverageSeverity`, `ThemePriorityScore`, `AverageOpportunityScore`

The public evidence CSV has 14 blank `ReviewURL` values, 2 blank `Rating` values, and no populated `HumanReviewFlag` values.
Observed sentiment in the local evidence CSV: 107 negative, 3 positive.
Observed themes in the local evidence CSV: 6.
Observed sources in the local evidence CSV: 4.

## Dashboard inspection

Current app: `discovery-engine/dashboard/app.py`
- Streamlit, pandas, and Plotly dashboard.
- Reads only local public CSV files from `dashboard/data/public`.
- Uses `Path(__file__).parent`.
- Includes overview, problem-landscape, repeat-booking, voice-of-customer, and method/limitations tabs.
- Uses review-level filters and an aggregate theme view.
- Has no Google Sheets connection.
- Contains hardcoded research counts (`109`, `110`, `106`, `107`, `33`) in headline, caption, and method sections.
- Uses `st.cache_data` for local CSV loading.
- Uses inline CSS and Plotly charts.
- Exports filtered evidence as `filtered_evidence.csv`, which is already gitignored.

Local environment:
- Python `3.14.7`
- `streamlit==1.40.2`
- `pandas==2.3.3`
- `plotly==5.24.1`
- `numpy==2.5.5`
- `gspread` not installed
- `google-auth` not installed

Declared requirements are stale for pandas:
- `streamlit==1.40.2`
- `pandas==2.2.3`
- `plotly==5.24.1`

## Authentication and connection findings

- No Streamlit secrets file exists.
- No service-account JSON file exists in the dashboard directory.
- No local OAuth client configuration exists.
- The n8n workflow uses an OAuth2 credential reference, but its credential values were not accessed.
- Live Google Sheets refresh is therefore not configured and was not verified.
- A local read-only service account is the recommended dashboard authentication path. The sheet must be shared with the service account email as Viewer.
- Dashboard refresh must remain optional and must fall back to the local CSV files when credentials, permissions, tabs, or schema validation fail.

## Initial risk notes

- Live `Analysis_Results` has 16 columns, but the local fallback CSV has 9. The dashboard must accept the live schema while using only the columns it needs.
- The sheet tab is `Evidence_Log`, not `Evidence-Log`.
- Hardcoded counts can become inconsistent with data; these must be calculated or, for bias metrics, limited to live `Bias_Analysis`.
- Local data has no `bias_analysis.csv`; bias metrics must not be invented for the CSV fallback.
- The workflow and research data must remain unchanged.
- No git commit should be created.

## Planned read-only dashboard refresh contract

1. Load local public CSV files on first page load.
2. Show a manual "Refresh from Google Sheets" control when read-only auth is configured.
3. Read `Analysis_Results`, `Evidence_Log`, and `Bias_Analysis`.
4. Validate each tab exists and matches the expected header schema.
5. Preserve original column names and order.
6. On success, use live data and display the source plus last successful refresh time.
7. On missing auth, permission failure, API failure, empty tab, or schema mismatch, show a clear warning and use the local CSV fallback.
8. Never write to Google Sheets, n8n, or research data.
9. Do not use continuous polling; fetch only on page load from cache or explicit manual refresh.
