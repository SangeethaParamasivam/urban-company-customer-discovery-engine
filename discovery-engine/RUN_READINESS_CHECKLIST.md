# Run-readiness checklist (read before executing n8n)

## Can this workflow be imported?

The JSON is structurally valid and its Code nodes pass the included regression tests. Importing it into n8n is the next safe step. Import success does not guarantee that connected accounts, the Ollama endpoint, or the Google Sheet are available.

## Required connections

After import, verify both credential selectors in the imported workflow:

1. **Google Sheets OAuth2** on `Get row(s) in sheet`, `Analysis_Results`, `Evidence-Log`, and `Bias_Analysis`. Select the Google account that can access the project spreadsheet.
2. **Ollama account** on `Ollama Chat Model`. Confirm the Ollama base URL is reachable from the machine/container running n8n and that `qwen2.5:3b` is already pulled there.

If n8n is running in Docker, `localhost` inside the container is the container itself, not the Windows host. Configure a host-reachable Ollama URL in the Ollama credential. If n8n is cloud-hosted, a local Ollama instance is not automatically reachable.

## Input scope

The workflow reads the `N8n-testdata` tab, not the raw workbook directly. The Limit node is set to 600 and processes at most the first 600 items reaching it in one execution. It does not automatically process all 1,480 eligible records. Before claiming a 1,480-record run, confirm those eligible rows are loaded into `N8n-testdata`; this workflow does not implement multi-batch pagination.

## Protect existing output data

All three output nodes use **Append**: `Analysis_Results`, `Evidence_Log`, and `Bias_Analysis`. A repeat run appends another set of rows. Back up all three tabs before a clean run. Only after checking the backup, clear data rows beneath the existing headers if you intend to replace the prior run. Never delete or rename the headers/tabs.

## First controlled execution

1. Import the JSON and reselect/verify credentials.
2. Confirm the input tab contains only the records intended for this test.
3. Confirm the Ollama model is reachable.
4. Back up the three output tabs.
5. Run a small controlled test (for example, 5–10 records using a temporary test copy of the input sheet).
6. Check all three output tabs and verify 25 Evidence_Log columns, 16 Analysis_Results columns, and 7 Bias_Analysis columns.
7. Only then plan the full run. This workflow has no On Error Continue recovery path; a model/API error can stop execution before downstream writes.

## Not tested in this package audit

- Import into the user's n8n instance.
- User's Google Sheets or Ollama credentials/endpoints.
- Live model execution or Google Sheets writes.
- Full 1,480-record processing.
- Browser rendering or live dashboard refresh.

Do not describe any of those as verified until an execution export or screenshot exists.


## See also
`EVALUATOR_GUIDE.md` (repository root) gives the full import, sheet-header, credential and sample-input procedure. No public deployment exists.
