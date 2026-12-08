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
| Packaging | No reproducible protected-structure check; no sample input; docs stale | `verify_protected_structures.py` + baseline; `check_js_python_parity.py`; 8-review real sample input; README, evaluator guide, test report, checklist; figures updated; earlier-stage reports bannered as historical | repo-wide |

Not changed: Google Sheets IDs/tabs/headers/mappings, credentials, node IDs/names/positions/connections, the other four Code nodes, source reviews, opportunity handling (still unscored), data under `data/audit/` (labelled historical in `data/audit/LEGACY_README.md`). The maintained `prompt.txt` and its embedded Basic LLM Chain copy were deliberately updated together for sentiment-classification guidance; the output JSON schema was not changed.

## Modified files (28) and new files
Modified: `README.md`, `CANDIDATE_CORRECTION_LOG.md`, `DASHBOARD_FIX_CHANGELOG.md` (banner), `audit/README.md`, `audit/FINAL_CORRECTION_REPORT.md`, `audit/PROTECTED_STRUCTURE_VERIFICATION.md`, `audit/TEST_RESULTS.txt` (banners),
`discovery-engine/`: `AI_EVIDENCE_LOG.md`, `DASHBOARD_GUIDE.md`, `DATA_DICTIONARY.md`, `FINAL_AUDIT_REPORT.md` (banner), `INITIAL_INSPECTION_REPORT.md` (banner), `METHOD_AND_LIMITATIONS.md`, `RUN_READINESS_CHECKLIST.md`, `WORKFLOW_GUIDE.md`, `dashboard/README.md`, `dashboard/app.py`,
`dashboard/data/public/dashboard_{analysis,bias,evidence,metrics,sources}.csv`, `scripts/discovery_rules.py`, `scripts/enrichment.py`, `tests/test_pipeline.py`, `workflows/Urban Company Customer Discovery Engine FINAL - PART 1 COMPLETE.json` (only `Parse Analysis.jsCode`), `workflows/src/parse_analysis.js`, `workflows/tests/test_workflow_nodes.js`.
New: `EVALUATOR_GUIDE.md`, `IMPLEMENTATION_NOTE.md`, `TEST_REPORT.md`, `SUBMISSION_CHECKLIST.md`, `FINAL_PROTECTED_STRUCTURE_VERIFICATION.md`, `audit/protected_baseline.json`, `audit/pre_final_originals/`, `discovery-engine/sample_input/`, `discovery-engine/data/audit/LEGACY_README.md`, `discovery-engine/scripts/verify_protected_structures.py`, `discovery-engine/scripts/check_js_python_parity.py`.

## Results (110-row snapshot only, not the complete raw dataset)
96 eligible rows processed; **38 Valid, 58 Incomplete, 14 Excluded**; **9** aggregate groups; Valid sentiment 37 negative / 1 positive; Valid repeat signals 37 Unclear / 1 Negative (stated reliance warning, not verified churn).
The fall from 57 to 38 Valid is caused by the stricter grounding: 129 of 385 populated field values in the snapshot were rejected (256 grounded). The snapshot is an earlier model run, heavily skewed to 1-star reviews (83 of 110).

## Tests actually run (details in `TEST_REPORT.md`)
33 Python tests and 45 JavaScript workflow-node tests pass; Python compiles; Code-node sources parse; 10 JSON files parse; protected-structure verifier passes (and fails when mutated); JS and Python grounding agree on 880/880 field checks; derived CSVs reproduce from the snapshot; dashboard metrics reconcile.
New tests use real reviews from the data (refrigerator "problem resurfaces", double no-show, urgent-reliance warning, ease-of-use praise); six of them fail on the previous code.

## Remaining limitations
- Grounding, severity, repeat and taxonomy rules are **approximate rule-based validation**: not human validation, not a semantic model. No golden-set labels or agreement rates exist.
- No live n8n, Google Sheets, Ollama or browser execution; the Streamlit dashboard was not launched (not installable offline). `app.py` was compiled and its data layer tested.
- The full 1,480-record run has not been executed; the workflow's Limit node caps a run at 600 records.
- No public workflow deployment or evaluator link exists (see `EVALUATOR_GUIDE.md`).
- Opportunity remains unscored; survey/interview data is not in the repository.
- Raw-workbook audit CSVs are historical and could not be regenerated.


## Final AI-classification accuracy pass — 2026-12-04

The supplied ZIP was re-opened and tested before changes. Two further classification weaknesses were identified and corrected:

- **Subtheme grounding:** recognized subthemes now have source-text evidence checks. If the model labels a review as (for example) `Price Increase` when the text contains no pricing evidence, the record is marked `Incomplete`, confidence is forced to `Low`, and it cannot enter valid aggregates.
- **Sentiment:** the parser does not deterministically reject sentiment labels using keyword contradictions. Negation, historical wording and mixed clauses made the earlier lexical guard unreliable. Sentiment is an LLM interpretation and must be spot-checked against the source review; contradictory labels can still pass parser validation.
- **Taxonomy consistency:** `Poor Work Quality` and `Incomplete Work` now map to `Service Experience`, as defined in the maintained prompt. `Professional Quality` remains for professional conduct, behaviour and skill.
- **Prompt alignment:** the maintained LLM prompt explicitly asks the model to ground theme/subtheme and sentiment in review wording, and the final self-check list has been corrected to sequential numbering.
- **Regression coverage:** JS tests cover unsupported subthemes, explicit late-arrival and app-loading language, no-show phrasing, generic-word false positives, and the poor-work-quality taxonomy mapping. Sentiment contradiction detection is not claimed as a deterministic parser feature. A new prompt regression test protects the LLM instructions for negation, historical wording and genuinely mixed evaluations; this checks prompt content and synchronization, not live model classification accuracy.
- **Protected structure verifier:** it now permits only the maintained `Basic LLM Chain` prompt text to differ from the original baseline; all other non-code node parameters remain protected. The prompt in the workflow must exactly match `workflows/src/prompt.txt`.

Verified offline after the final targeted correction pass: 33 Python tests passed; 45 JavaScript workflow-node tests passed; protected workflow/Sheets/source-data verification passed; JS/Python field-grounding parity passed (880 checks, zero mismatches). The final parser additions require more specific evidence for pricing increases, unexpected charges, subscription renewal, unresolved repairs and poor work quality; they also recognize explicit late-arrival duration/promised-time wording, app-loading failures and electrician repair/damage wording. The LLM prompt now includes clause-level guidance for negation, historical praise and mixed sentiment, with regression coverage for prompt synchronization. The final workflow contains 15 operational nodes. Two disconnected sample fixture nodes (`Sample Reviews` and `Sample Reviews1`) were removed from the active workflow. The remaining node IDs, names, positions, credentials, connections, and 25/16/7 Google Sheets schemas are preserved.

**Not performed:** no live Ollama call, live n8n execution/import, Google Sheets read/write, Streamlit browser launch, or update to an already deployed instance. The ZIP contains the corrected workflow and source files; the updated workflow must be imported into the user's n8n environment before these final corrections are active there. No real model output from the eight sample reviews was present in the ZIP, so these changes are regression-tested against controlled parser cases, not claimed as a new live AI run.


## 2026-12-04 final completion addendum

- Added a 50-review assistant-authored draft benchmark from the existing source snapshot (44 Google Play, 6 Apple App Store); no synthetic reviews or source data changes.
- Retrospective stored-output comparison: 31/50 theme, 18/50 subtheme after alias normalisation, 47/50 sentiment, and 27/50 exact quote substrings. This is not live inference; 39/50 cases have at least one mismatch. Independent human adjudication is required.
- Added semantic disambiguation guidance to the prompt and synchronized the embedded n8n prompt. Fixed the prompt's text-field/null contradiction.
- Corrected the workflow builder to remove only the two verified disconnected legacy fixture nodes. It now builds a 15-node production workflow and validates the remaining nodes/connections.
- Final offline test rerun: 38 Python and 45 JavaScript tests passed; protected structure passed; Python/JavaScript parity passed 880/880; syntax and compilation passed.
- No Ollama, n8n instance, Google Sheets credentials or browser session were available. No live model inference, sheet writes, full 1,480-record run or browser launch is claimed.
