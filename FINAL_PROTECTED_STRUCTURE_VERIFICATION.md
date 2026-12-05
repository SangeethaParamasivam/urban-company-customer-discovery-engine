# Final protected-structure verification

Reproduce with `python discovery-engine/scripts/verify_protected_structures.py` (compares against `audit/protected_baseline.json`, captured from the package supplied before the final completion pass).
The verifier was also mutation-tested: temporarily altering a credential reference and a Google Sheets column id made it report FAIL for both; the workflow file was then restored byte-for-byte.

## Verifier output
```text
PASS Node count and IDs [15 nodes]
PASS Disconnected sample nodes removed
PASS Node names
PASS Node types
PASS Node positions
PASS Node credential references
PASS Non-code node parameters (incl. Google Sheets documents, tabs, columns, mappings)
PASS Code-node changes limited to the allowed node(s) [changed: Parse Analysis]
PASS Connections
PASS Workflow-level settings, pinData, meta, version ids
PASS Google Sheets output schemas (25/16/7) [{"Get row(s) in sheet": 0, "Analysis_Results": 16, "Evidence-Log": 25, "Bias_Analysis": 7}]
PASS Source ReviewID/ReviewText (evidence_log.csv) [110 rows]
PASS evidence_log.csv column headers and order
```

## What this confirms
- **n8n:** 15 retained production nodes with identical IDs, names, types, positions and credential references; identical connections; identical workflow-level settings. The two disconnected sample Set nodes were removed and the baseline was updated to 15 nodes.
- **Google Sheets:** the four Sheets nodes have identical spreadsheet/document references, tab names, column schemas (Analysis_Results 16, Evidence_Log 25, Bias_Analysis 7) and field mappings, append behaviour included. Verified as "all node parameters other than Code-node bodies are identical".
- **Code nodes:** only `Parse Analysis` changed (its code embeds `workflows/src/parse_analysis.js`); the other four Code nodes are byte-identical (after line-ending normalisation).
- **Source data:** `ReviewID` and `ReviewText` of all 110 snapshot rows, and the `evidence_log.csv` headers and order, are identical to the baseline.
- **Dashboard:** `app.py` changed only in labels, captions and one caveat bullet (diff available against `audit/pre_final_originals/discovery-engine/dashboard/app.py`); the five sections, layout, filters, local-CSV fallback and read-only Google Sheets integration were not modified. **The dashboard was not launched in a browser**, so layout preservation is verified by diff only.

## Files byte-identical to the previous package (SHA-256 compared)
| File | Identical |
|---|---|
| `discovery-engine/dashboard/data/public/evidence_log.csv` | yes |
| `discovery-engine/dashboard/data/public/analysis_results.csv` | yes |
| `discovery-engine/workflows/src/clean_reviews.js` | yes |
| `discovery-engine/workflows/src/aggregate_results.js` | yes |
| `discovery-engine/workflows/src/evidence_log.js` | yes |
| `discovery-engine/workflows/src/bias_analysis.js` | yes |
| `discovery-engine/workflows/src/prompt.txt` | yes |
| `discovery-engine/workflows/scripts/build_final_workflow.py` | no (cleanup pass removes disconnected sample nodes) |
| `discovery-engine/data/audit/dataset_audit.csv` | yes |
| `discovery-engine/data/audit/language_summary.csv` | yes |
| `discovery-engine/data/audit/processed_quality_summary.csv` | yes |
| `discovery-engine/data/audit/source_summary.csv` | yes |
| `discovery-engine/scripts/build_dashboard_data.py` | yes |
| `discovery-engine/scripts/audit_raw_dataset.py` | yes |
| `discovery-engine/golden_set/annotation_template_20_real_reviews.csv` | yes |
| `discovery-engine/dashboard/requirements.txt` | yes |

## Changed on purpose (not protected structures)
`workflows/src/parse_analysis.js`, the `Parse Analysis` code inside the workflow JSON, `scripts/discovery_rules.py`, `scripts/enrichment.py`, `workflows/scripts/build_final_workflow.py`, `audit/protected_baseline.json`, `dashboard/app.py` (text only), regenerated derived CSVs (`dashboard_*.csv`), tests, and documentation. See `IMPLEMENTATION_NOTE.md`.
Originals of every modified file are preserved in `audit/pre_final_originals/`.
