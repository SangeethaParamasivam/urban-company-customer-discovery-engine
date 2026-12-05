# Implementation note - final completion pass

Base: `UrbanCompany_Customer_Discovery_Engine_Corrected.zip`. Originals of every modified file are in `audit/pre_final_originals/`. Verification: `TEST_REPORT.md`, `FINAL_PROTECTED_STRUCTURE_VERIFICATION.md`.

## What was changed

| Area | Defect found | Correction | Where |
|---|---|---|---|
| Field grounding | A model-written field passed if it shared any single 4+ letter word with the review | Concept-overlap check (stems + small equivalent-word groups); at least half of the field's concepts and at least two (when it has two or more) must appear; numbers must appear in the review; boilerplate words ignored; two or more rejected fields make the record Incomplete | `parse_analysis.js` (embedded in workflow), `discovery_rules.py`, `enrichment.py` |
| Confidence | Model's "High" kept whenever the record was otherwise valid | Derived from validated evidence only (Low / Medium / High rule); model label ignored (kept as `ConfidenceLegacy` in derived files) | same |
| Recurring repair | "problem resurfaces" not recognised; such a review kept a "Booking Cancellation" label the text did not support | Recurrence terms recognised; Service Experience / Unresolved Repair; severity 4 on the existing 0-4 scale | same |
| Terminology | Self-reported repeats labelled "Actual:" | "Customer-reported past:" (intentions stay "Intention:") | same |
| Derived datasets | Snapshot figures stale; a metric row held a hard-coded "57 valid" string | Rebuilt offline from the committed snapshot; string now computed | `dashboard_*.csv`, `enrichment.py` |
| Dashboard | Labels/captions described the old validity rule | Text only: KPI sub-labels, captions, one caveat bullet. Layout, sections and logic untouched | `dashboard/app.py` |
| Packaging | No reproducible protected-structure check; no sample input; docs stale | `verify_protected_structures.py` + baseline; `check_js_python_parity.py`; 8-review real sample input; README, user guide, test report, checklist; figures updated; earlier-stage reports bannered as historical | repo-wide |

Not changed: Google Sheets IDs/tabs/headers/mappings, credentials, node IDs/names/positions/connections, the other four Code nodes, `prompt.txt`, source reviews, opportunity handling (still unscored), data under `data/audit/` (labelled historical in `data/audit/LEGACY_README.md`).

## Modified files (28) and new files
Modified: `README.md`, `CANDIDATE_CORRECTION_LOG.md`, `DASHBOARD_FIX_CHANGELOG.md` (banner), `audit/README.md`, `audit/FINAL_CORRECTION_REPORT.md`, `audit/PROTECTED_STRUCTURE_VERIFICATION.md`, `audit/TEST_RESULTS.txt` (banners),
`discovery-engine/`: `AI_EVIDENCE_LOG.md`, `DASHBOARD_GUIDE.md`, `DATA_DICTIONARY.md`, `FINAL_AUDIT_REPORT.md` (banner), `INITIAL_INSPECTION_REPORT.md` (banner), `METHOD_AND_LIMITATIONS.md`, `RUN_READINESS_CHECKLIST.md`, `WORKFLOW_GUIDE.md`, `dashboard/README.md`, `dashboard/app.py`,
`dashboard/data/public/dashboard_{analysis,bias,evidence,metrics,sources}.csv`, `scripts/discovery_rules.py`, `scripts/enrichment.py`, `tests/test_pipeline.py`, `workflows/Urban Company Customer Discovery Engine FINAL - PART 1 COMPLETE.json` (only `Parse Analysis.jsCode`), `workflows/src/parse_analysis.js`, `workflows/tests/test_workflow_nodes.js`.
New: `USER_GUIDE.md` (created as `EVALUATOR_GUIDE.md` in this pass, later renamed), `IMPLEMENTATION_NOTE.md`, `TEST_REPORT.md`, `SUBMISSION_CHECKLIST.md`, `FINAL_PROTECTED_STRUCTURE_VERIFICATION.md`, `audit/protected_baseline.json`, `audit/pre_final_originals/`, `discovery-engine/sample_input/`, `discovery-engine/data/audit/LEGACY_README.md`, `discovery-engine/scripts/verify_protected_structures.py`, `discovery-engine/scripts/check_js_python_parity.py`.

## Results (110-row snapshot only, not the complete raw dataset)
96 eligible rows processed; **38 Valid, 58 Incomplete, 14 Excluded**; **9** aggregate groups; Valid sentiment 37 negative / 1 positive; Valid repeat signals 37 Unclear / 1 Negative (stated reliance warning, not verified churn).
The fall from 57 to 38 Valid is caused by the stricter grounding: 129 of 385 populated field values in the snapshot were rejected (256 grounded). The snapshot is an earlier model run, heavily skewed to 1-star reviews (83 of 110).

## Tests actually run (details in `TEST_REPORT.md`)
33 Python tests and 26 JavaScript workflow-node tests pass; Python compiles; Code-node sources parse; 10 JSON files parse; protected-structure verifier passes (and fails when mutated); JS and Python grounding agree on 880/880 field checks; derived CSVs reproduce from the snapshot; dashboard metrics reconcile.
New tests use real reviews from the data (refrigerator "problem resurfaces", double no-show, urgent-reliance warning, ease-of-use praise); six of them fail on the previous code.

## Remaining limitations
- Grounding, severity, repeat and taxonomy rules are **approximate rule-based validation**: not human validation, not a semantic model. No golden-set labels or agreement rates exist.
- No live n8n, Google Sheets, Ollama or browser execution; the Streamlit dashboard was not launched (not installable offline). `app.py` was compiled and its data layer tested.
- The full 1,480-record run has not been executed; the workflow's Limit node caps a run at 600 records.
- No public workflow deployment or evaluator link exists (see `USER_GUIDE.md`).
- Opportunity remains unscored; survey/interview data is not in the repository.
- Raw-workbook audit CSVs are historical and could not be regenerated.

## Documentation finalisation pass

This later pass changed documentation only. No workflow JSON, Code-node source, Google Sheets mapping, dataset, dashboard logic or calculation was modified.

- Renamed the evaluator-facing guide to `USER_GUIDE.md` and rewrote it as a product user guide covering setup, the five dashboard sections, interpretation, the real data lifecycle (append-only outputs, live keep-last dedupe by sheet row order, local no-dedupe, cached refresh) and the distinctions between raw, appended, unique, Valid, historical and live counts.
- Rewrote `README.md` as a product README and updated `METHOD_AND_LIMITATIONS.md`, `DATA_DICTIONARY.md`, `AI_EVIDENCE_LOG.md` and `DASHBOARD_GUIDE.md` to the verified 110-row snapshot figures (38 Valid, 37 negative / 1 positive, severity 10/1/4/17/6, 9 aggregate groups). This removed the older 57-Valid tables and the "56 negative" dashboard error.
- Added the final-handover test status to `TEST_REPORT.md`: the Node suite was re-run (26/26); pandas-dependent Python checks were not re-run because the Application Control policy blocks the pandas DLL.
- Updated `SUBMISSION_CHECKLIST.md` and the target GitHub repository status.

Historical figures in dated audit addenda and `audit/pre_final_originals/` are retained as historical records and are explicitly superseded where they conflict with the current figures.

## Cleanup pass (2026-12-05)

- Removed the two disconnected `Sample Reviews` / `Sample Reviews1` Set nodes; regenerated the workflow to **15 nodes / 12 connection groups** with SHA-256 `658C3B730536EBDFAD25FADA0C0A3C1F19D41A9F5F0B5FEF60E094391479E4B4`; updated `audit/protected_baseline.json` and the verifier.
- Reconciled `Poor Work Quality` and `Incomplete Work` to `Service Experience`; added severity rules for random/pending/hidden charges and explicit unfair price increases in both JS and Python.
- Added 21 regression tests (ten reconstructed real-review fixtures, six strict-quote cases, five theme-allowlist cases). The Node suite now passes **47/47**; `verify_protected_structures.py` passes at 15 nodes; modified Python files compile. The pandas-dependent Python suite and live integrations remain unrun.
