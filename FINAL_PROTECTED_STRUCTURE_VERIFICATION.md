# Final protected-structure verification

Final rerun: 2026-12-06. Reproduce from the project root with:

```bash
python discovery-engine/scripts/verify_protected_structures.py
```

The verifier compares the current workflow with `audit/protected_baseline.json`. It explicitly allows the maintained `Basic LLM Chain` prompt text to change, but checks that it exactly matches `discovery-engine/workflows/src/prompt.txt`. It continues to protect every other non-code node parameter, including Google Sheets documents, tabs, headers, columns, mappings, credentials and append behaviour.

## Current verifier result

```text
PASS Node count and IDs [15 operational nodes]
PASS Node names
PASS Node types
PASS Node positions
PASS Node credential references
PASS Non-code node parameters (except maintained LLM prompt text; Sheets documents/tabs/columns/mappings protected)
PASS LLM prompt matches maintained prompt.txt
PASS Code-node changes limited to the allowed node(s) [changed: Parse Analysis]
PASS Connections
PASS Workflow-level settings, pinData, meta, version ids
PASS Google Sheets output schemas (25/16/7)
PASS Source ReviewID/ReviewText (evidence_log.csv) [110 rows]
PASS evidence_log.csv column headers and order
```

## What this confirms

- **n8n structure:** 15 operational nodes remain. The two disconnected sample fixture nodes were deliberately removed; IDs, names, types, positions, credentials, connections and workflow-level settings for all remaining nodes are preserved.
- **Google Sheets:** output schemas remain Analysis_Results 16 columns, Evidence_Log 25 columns and Bias_Analysis 7 columns. Spreadsheet/document references, tabs, headers, mappings and append behaviour are protected.
- **Allowed workflow changes:** only the `Parse Analysis` Code node and the maintained `Basic LLM Chain` prompt text were changed in the workflow. The prompt embedded in the workflow matches `workflows/src/prompt.txt`.
- **Source data:** all 110 snapshot ReviewID/ReviewText pairs and Evidence Log column headers/order match the protected baseline.
- **Tests:** see `TEST_REPORT.md` for Python, JavaScript and parity results.

## Final 2026-12-06 rerun

- Python tests: 42/42 passed.
- JavaScript workflow-node tests: 88/88 passed.
- Python/JavaScript field-grounding parity: 880 checks, 0 mismatches.
- Python compilation and workflow JSON parsing: passed.
- The verifier confirms only the Parse Analysis Code node changed; all protected structures remain unchanged.
- Live n8n execution is still required to confirm the target n8n version propagates `pairedItem` through Basic LLM Chain as expected.

## Important boundaries

This is a static/offline verification. It does not establish that the workflow was imported into or deployed on the user's live n8n instance. No live Ollama call, n8n execution, Google Sheets read/write, or browser-based Streamlit verification was performed. The Streamlit dashboard data files are unchanged in schema; the app was not launched in a browser.
