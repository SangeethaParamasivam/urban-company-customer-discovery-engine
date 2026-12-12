URBAN COMPANY DISCOVERY ENGINE — COMBINED OPENCODE PACKAGE

This package combines the existing project ZIP with the separately supplied 1,480-review input CSV and screening export workbook.

PROJECT
- Existing project files, workflow JSON/source, scripts, tests, dashboard, audit records, and documentation are preserved from the supplied 2026-12-06 project ZIP.
- No existing workflow files or project files were intentionally edited during packaging.

RESEARCH INPUTS (research_input/)
1. N8n-testdata_ELIGIBLE_INPUT_1480_rows.csv
   - 1,480 source review records.
   - Columns: Title, Review, Review URL, Rating, Source, Date, Review ID.
   - 1,480 non-empty, unique Review IDs verified at packaging time.
   - This is the input to use for any requested review-by-review semantic analysis.

2. UrbanCompany_1480_GoogleSheets_Format_SCREENING_EXPORT.xlsx
   - Screening export with tabs Evidence_Log (25 columns), Analysis_Results (16 columns), Bias_Analysis (7 columns).
   - This is a screening/reference export and schema reference. It must NOT be represented as proof that all 1,480 reviews have already received individually validated semantic coding.

IMPORTANT ANALYSIS INSTRUCTIONS
- Analyse the CSV review text individually if performing semantic coding.
- Preserve original review IDs, review text, source fields, and the existing Google Sheets headers/order/mappings.
- Do not treat screening labels, keyword matches, dashboard snapshots, or sample/benchmark files as completed analysis of all 1,480 reviews.
- Do not infer actual 90-day repeat booking from app reviews. Explicit intent, inferred risk, and observed booking behaviour must remain separate.
- Do not claim Google Sheets was updated unless an actual successful write is verified.
- Do not commit or push changes unless separately instructed.

PACKAGING VALIDATION
- Source project ZIP integrity checked.
- Review CSV: 1,480 rows; expected 7 columns; 1,480 non-empty unique Review IDs.
- Screening workbook tabs checked: Evidence_Log, Analysis_Results, Bias_Analysis.

WORKFLOW OUTPUT, GOOGLE SHEETS AND DASHBOARD DATA
- The n8n workflow processes research inputs and writes its outputs to the configured Google Sheets document.
- This Google Sheet is the workflow's working output.
- The Excel workbook (UrbanCompany_1480_GoogleSheets_Format_SCREENING_EXPORT.xlsx) is a saved export/reference of workflow results.
- The dashboard uses the prepared dataset committed in its configured public data folder (discovery-engine/dashboard/data/public).
- The dashboard does not automatically load an evaluator's personal Excel file or Google Sheets.
- Evaluators should use the project's bundled dataset when exploring the dashboard.

Workflow research inputs and packaging notes:
https://github.com/SangeethaParamasivam/urban-company-customer-discovery-engine/blob/v1-final/research_input/README_INPUTS.txt

Google Sheets output from the n8n workflow:
https://docs.google.com/spreadsheets/d/1azR57gJ_zqfgTLjOerVBDwvM_DdFanvltB5T-uFpgbM/edit?gid=1847250408#gid=1847250408

Note for evaluators: The dashboard demonstrates the prepared research dataset included in this repository. It is not connected to your personal Google Sheets or local Excel files. The linked Google Sheet shows the workflow output, while the dashboard uses its separately bundled dataset. Please use these project-provided resources to evaluate the workflow and dashboard.
