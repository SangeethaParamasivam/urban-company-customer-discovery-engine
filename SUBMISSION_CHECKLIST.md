# Submission checklist

| # | Item | Status | Notes |
|---|---|---|---|
| 1 | Final project ZIP `UrbanCompany_Customer_Discovery_Engine_FINAL.zip` | Done | Delivered with `UrbanCompany_Customer_Discovery_Engine_FINAL.zip.sha256`. A ZIP cannot contain its own checksum, so the SHA-256 is a separate file. |
| 2 | Final n8n workflow JSON | Done | `discovery-engine/workflows/Urban Company Customer Discovery Engine FINAL - PART 1 COMPLETE.json` (17 nodes). SHA-256 in `WORKFLOW_GUIDE.md`. |
| 3 | Import and run instructions | Done | `README.md`, `USER_GUIDE.md` |
| 4 | Safe sample input | Done | `discovery-engine/sample_input/n8n_testdata_sample_8_real_reviews.csv` (8 real reviews, original text) |
| 5 | Required sheet headers documented | Done | `USER_GUIDE.md` (generated from the workflow) |
| 6 | Dashboard code + local launch instructions | Done (not launched here) | `README.md`; browser launch not verified in the packaging environment |
| 7 | Tests and reports | Done | `TEST_REPORT.md`, `FINAL_PROTECTED_STRUCTURE_VERIFICATION.md`, `IMPLEMENTATION_NOTE.md` |
| 8 | Secrets check | Done | Pattern scan: no tokens, keys or credential files; one placeholder template in `DASHBOARD_GUIDE.md`. Credential values were never read. |
| 9 | **GitHub repository link** | **Done** | https://github.com/SangeethaParamasivam/urban-company-customer-discovery-engine (branch `main`). Final documentation was pushed and verified. |
| 10 | **Link where the workflow can be tested** | **Needs you / not available** | No public deployment exists and none is claimed. The GitHub link alone does not meet this requirement. Options are listed in `USER_GUIDE.md` (view-only sheet copy, screen recording, your own n8n). |
| 11 | **Hosted dashboard link** | **Not created** | Optional. Would need hosting (for example Streamlit Community Cloud) and, for live data, a read-only service account in that host's secrets. |
| 12 | Survey / interview data, golden-set labels, opportunity scores | Not in this package | Not fabricated; golden-set template is unlabelled; opportunity is unscored by design |
| 13 | Before any live run | Your action | Back up or clear the three output tabs (append behaviour); confirm Ollama model and Sheets credential |

Figures to quote (110-row snapshot only): 38 Valid, 58 Incomplete, 14 Excluded, 9 aggregate groups. Raw dataset: 1,611 collected, 1,480 eligible (from historical audit files).
