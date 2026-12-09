# Change report — final consistency corrections (9 December 2026)

Targeted correction pass on the integrated 1,480-record project. No rebuild, no
redesign, no reprocessing, nothing committed or pushed, nothing deployed.

## Files modified

| File | Change |
|---|---|
| `README.md` | Replaced the wrong "Individually analysed 1,480 / Pending 0" breakdown with the verified 9-row processing table plus the four required explanations (265 = subset of 370; AI-assisted, not human adjudication; 1,110 rule-based pending; 1,480 ≠ 1,480 LLM calls). Valid sentiment now labelled "1,309 Valid records only". |
| `discovery-engine/AUDIT_RECONCILIATION_2026-12-08.md` | Funnel rebuilt around "Reviews processed by the Discovery Engine" with the 370 / 265 / 94 / 171 / 1,110 split; new provenance table (72 / 30 / 2 / 1 / 265 / 1,110 = 1,480) and a note that the 265 are a subset, not extra analyses. 8 December figures kept and dated as historical. |
| `discovery-engine/METHOD_AND_LIMITATIONS.md` | Data section now states 370 individual LLM analyses + 1,110 rule-based pending; new "Secondary evidence review (9 December 2026)" subsection with the stage table; stale 1,215/20-group figures replaced with 1,309 / 27 groups / 9 themes; sentiment 797/419/93; repeat signals 1,301/5/3; severity distribution; source table corrected (1,076 / 230 / 3 = 1,309); the 38-record findings block retitled as historical. |
| `discovery-engine/scripts/verify_checkpoint_records.mjs` | Default `--checkpoint` is now `discovery-engine/data/audit/opencode_full/checkpoint_final.jsonl` (default `--out` is `record_level_audit_final.csv`, so the historical register is not overwritten). Custom `--checkpoint` / `--out` still work. Added `checkpoint`, `totalRecords`, `uniqueIds`, `missingRecords`, `extraRecords` and `originalLlmAnalyses` (370 = 105 untouched LLM + 265 secondary) to the summary; existing keys and validation logic untouched. |
| `discovery-engine/scripts/verify_final_outputs.py` | Sentiment is now computed on `QualityStatus == "Valid"` only and emitted as `valid_sentiment` (+ `valid_sentiment_total`); the whole-file breakdown moved to `all_record_sentiment` with its own total. Added a failure check that the Valid sentiment total equals the Valid row count. All other checks and failure reporting unchanged. |
| `discovery-engine/workflows/public/UrbanCompany_Discovery_Engine_workflow_PUBLIC_SANITISED.json` (new) | Public copy of the working n8n export: spreadsheet ID, Sheet URLs and credential IDs replaced with placeholders. Same 15 nodes, node IDs, names, types, connections, Code-node sources, prompt, tabs, GIDs and column mappings. |
| `discovery-engine/workflows/public/README.md` (new) | Labels the copy, lists exactly what was redacted and what is identical, and explains re-binding credentials after import. |
| `discovery-engine/dashboard/app.py` | One constant: `DEFAULT_SPREADSHEET_ID` is no longer the real sheet ID (now `""`), so the public copy does not ship it; live mode is configured by `GOOGLE_SHEETS_SPREADSHEET_ID`. No layout, styling, KPI, figure or wording change. |
| `discovery-engine/DASHBOARD_GUIDE.md` | Sheet-ID examples replaced with `<YOUR_SPREADSHEET_ID>`; "no hardcoded fallback" note; stale 1,215 / 265 / 20-group / 133-empty figures replaced with 1,309 / 171 / 27 / 74. |
| `discovery-engine/DATA_DICTIONARY.md` | Processed-snapshot, valid-theme and source-coverage tables corrected to the final 9 December figures. |
| `discovery-engine/AI_EVIDENCE_LOG.md` | Appended a dated 9 December addendum (secondary review, final position, provenance, what is still outstanding). The 8 December entry is preserved unchanged. |
| `discovery-engine/WORKFLOW_GUIDE.md`, `discovery-engine/INITIAL_INSPECTION_REPORT.md` | Real spreadsheet ID replaced with a placeholder and a pointer to `workflows/public/README.md`. |
| `deliverables/app.py` | Exact copy of the updated dashboard app. |
| `deliverables/CHANGE_REPORT_2026-12-09_FINAL_CORRECTIONS.md` (this file) | — |

Regenerated automatically by the verification runs: `record_level_audit_final.csv`,
`record_level_audit_summary.json`, `final_verification_summary.json`.

## Not changed

Final checkpoint and its backups, original `checkpoint.jsonl`, review IDs, review
text and URLs, the working n8n workflow (node IDs, names, connections, logic,
prompts, 20-key schema), Sheets tab names/GIDs/columns/mappings, dashboard layout
and KPI wording, audit registers and provenance records. Nothing synthetic was
created and no review was reprocessed or re-analysed.

## Verification actually run (from `discovery-engine/`)

| Command | Result |
|---|---|
| `python -m unittest discover -s tests` | `Ran 42 tests ... OK` |
| `node workflows/tests/test_workflow_nodes.js` | `All 88 workflow node tests passed` |
| `python scripts/verify_protected_structures.py` | every check `PASS`, exit 0 |
| `python scripts/verify_final_outputs.py` | `"failures": []`, exit 0 |
| `node scripts/verify_checkpoint_records.mjs` (no args) | exit 0; `checkpoint_final.jsonl`; 1,480 records / 1,480 unique / 0 duplicates / 0 missing / 0 extra; `originalLlmAnalyses` 370; secondary 265; rule-based 1,110; model breakdown 72 / 30 / 2 / 1 / 265 / 1,110 |
| `node scripts/verify_checkpoint_records.mjs --checkpoint .../checkpoint.jsonl --out <tmp>` | exit 0; reports the pre-review state (370 LLM, 265 Incomplete, 0 secondary) — custom path still supported |
| `python scripts/verify_final_outputs.py` sentiment block | `valid_sentiment` 797 / 419 / 93, total 1,309; `all_record_sentiment` 807 / 562 / 108 / 3, total 1,480 |
| Streamlit `AppTest` on `dashboard/app.py` | 0 exceptions, 5 tabs, no error elements, "1,480" headline present |

Not run: the live n8n workflow, live Google Sheets writes, and any new LLM
analysis. No public URL exists — nothing was deployed.
