# Public (sanitised) n8n workflow export

`UrbanCompany_Discovery_Engine_workflow_PUBLIC_SANITISED.json` is a **copy** of the
working export `../Urban Company Customer Discovery Engine FINAL - PART 1 COMPLETE.json`
prepared for public distribution.

The working export is **unchanged** and remains the file the tests and the
project documentation refer to. Nothing about the user's private Google Sheets
setup or n8n instance was modified.

## What was redacted in the copy

| Field | Working export | Public copy |
|---|---|---|
| `parameters.documentId.value` (4 Google Sheets nodes) | the real spreadsheet ID | `REDACTED_SPREADSHEET_ID` |
| `parameters.documentId.cachedResultUrl` | Sheet URL | `https://docs.google.com/spreadsheets/d/REDACTED_SPREADSHEET_ID` |
| `parameters.sheetName.cachedResultUrl` | Sheet URL with GID | same placeholder URL |
| `credentials.*.id` (Google Sheets OAuth, Ollama) | real credential IDs | `REDACTED_CREDENTIAL_ID` |

## What is identical

* All 15 nodes: same node IDs, names, types and order.
* All connections, unchanged.
* All Code-node sources, the LLM prompt and the 20-key JSON contract, unchanged.
* Tab names, output column mappings and GIDs, unchanged.

## Using the public copy

Import it into your own n8n instance, then reconnect the Google Sheets and Ollama
credentials — n8n creates environment-specific credential IDs on import, so the
redacted IDs would have been replaced in any case. Point the four Google Sheets
nodes at your own spreadsheet (input tab `N8n-testdata`) and run.
