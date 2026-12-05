# Test report

Run date (UTC) for the detailed build-environment run: 2026-12-04 02:32  
Environment for that run: Python 3.12.3, Node v22.23.5, pandas 3.0.6, Linux  
All commands in the detailed section were executed from the project folder in an offline sandbox; the output below is the actual captured output.

> **Final handover re-run (2026-12-04, Windows, Node v24.21.0).** Only the Node workflow-node suite was re-executed: **26/26 passed**. The Python/pandas-dependent checks (unit tests, protected-structure verifier, JS-vs-Python parity, derived-CSV reproduction, Streamlit AppTest) could **not** be re-run because the environment's Application Control policy blocks the pandas DLL (`pandas/_libs/tslibs/...`). No code or data was changed between those 2026-12-04 runs and that documentation pass.
>
> **Cleanup-pass re-run (2026-12-05, Windows, Node v24.21.0).** Removed the two disconnected sample Set nodes, regenerated the workflow (**15 nodes**, 12 connection groups), and added 21 regression tests. The Node suite now passes **47/47**; the protected-structure verifier passes with 15 nodes; modified Python files pass `py_compile`. The pandas-dependent Python unit/parity/derived-CSV checks remain blocked by the same Application Control policy.

## Summary

| Check | Result |
|---|---|
| Python unit/regression tests (`python -m unittest discover -s tests -v`) | PASS |
| JavaScript workflow-node tests (`node workflows/tests/test_workflow_nodes.js`) | PASS |
| Python compilation of 9 files | PASS |
| JavaScript syntax validation of Code-node sources | PASS |
| JSON validation of 10 files | PASS |
| Protected-structure verification (`scripts/verify_protected_structures.py`) | PASS |
| JS vs Python grounding parity (`scripts/check_js_python_parity.py`) | PASS |
| Derived dashboard CSVs reproduce from the snapshot (rebuilt into a temp folder and compared) | PASS |
| Dashboard metric reconciliation (data layer) | PASS |

## Not run (cannot be run in this environment, so not claimed)

- Streamlit dashboard launch and browser rendering (Streamlit could not be installed: no network access). The dashboard data layer is covered by the checks above; `app.py` was syntax-compiled only.
- Live n8n import/execution, Google Sheets reads or writes, Ollama model calls, and the dashboard's live Google Sheets refresh.
- Human or semantic-model validation of field grounding; no human labels or agreement rates exist.

## Detailed output

### Python unit/regression tests (`python -m unittest discover -s tests -v`)
Result: **PASS**

```text
test_audit_helpers (test_pipeline.AuditArtifactTests.test_audit_helpers) ... ok
test_raw_audit_artifact_counts (test_pipeline.AuditArtifactTests.test_raw_audit_artifact_counts) ... ok
test_aggregate_and_metrics_artifacts (test_pipeline.DerivedDashboardTests.test_aggregate_and_metrics_artifacts) ... ok
test_evidence_snapshot_counts_and_columns (test_pipeline.DerivedDashboardTests.test_evidence_snapshot_counts_and_columns) ... ok
test_aggregate_is_valid_only (test_pipeline.EnrichmentTests.test_aggregate_is_valid_only) ... ok
test_explicit_urgent_reliance_warning_is_not_verified_churn (test_pipeline.EnrichmentTests.test_explicit_urgent_reliance_warning_is_not_verified_churn) ... ok
test_live_quality_proxy_requires_workflow_review_flag_clear (test_pipeline.EnrichmentTests.test_live_quality_proxy_requires_workflow_review_flag_clear) ... ok
test_metrics_and_bias (test_pipeline.EnrichmentTests.test_metrics_and_bias) ... ok
test_quality_status_and_legacy_preservation (test_pipeline.EnrichmentTests.test_quality_status_and_legacy_preservation) ... ok
test_sources_preserve_raw_audit_counts (test_pipeline.EnrichmentTests.test_sources_preserve_raw_audit_counts) ... ok
test_confidence_is_derived_not_trusted (test_pipeline.EvidenceGroundingTests.test_confidence_is_derived_not_trusted) ... ok
test_generic_dissatisfaction_is_not_a_non_return_signal (test_pipeline.EvidenceGroundingTests.test_generic_dissatisfaction_is_not_a_non_return_signal) ... ok
test_numbers_must_come_from_the_review (test_pipeline.EvidenceGroundingTests.test_numbers_must_come_from_the_review) ... ok
test_one_shared_word_is_not_evidence (test_pipeline.EvidenceGroundingTests.test_one_shared_word_is_not_evidence) ... ok
test_paraphrase_is_accepted_when_semantically_supported (test_pipeline.EvidenceGroundingTests.test_paraphrase_is_accepted_when_semantically_supported) ... ok
test_real_no_show_review (test_pipeline.EvidenceGroundingTests.test_real_no_show_review) ... ok
test_real_resurfaces_review_is_unresolved_repair_severity_4 (test_pipeline.EvidenceGroundingTests.test_real_resurfaces_review_is_unresolved_repair_severity_4) ... ok
test_self_reported_repeat_is_never_labelled_actual (test_pipeline.EvidenceGroundingTests.test_self_reported_repeat_is_never_labelled_actual) ... ok
test_protected_workflow_sheets_and_source_data_unchanged (test_pipeline.ProtectedStructureTests.test_protected_workflow_sheets_and_source_data_unchanged) ... ok
test_sample_input_is_real_snapshot_reviews (test_pipeline.ProtectedStructureTests.test_sample_input_is_real_snapshot_reviews) ... ok
test_clean_and_ground_fields (test_pipeline.RuleTests.test_clean_and_ground_fields) ... ok
test_language_bucket (test_pipeline.RuleTests.test_language_bucket) ... ok
test_opportunity_unscored_without_required_dimensions (test_pipeline.RuleTests.test_opportunity_unscored_without_required_dimensions) ... ok
test_repeat_signals_are_personal_and_conservative (test_pipeline.RuleTests.test_repeat_signals_are_personal_and_conservative) ... ok
test_scope_filters_and_quote_status (test_pipeline.RuleTests.test_scope_filters_and_quote_status) ... ok
test_severity_does_not_treat_figurative_words_as_injury (test_pipeline.RuleTests.test_severity_does_not_treat_figurative_words_as_injury) ... ok
test_theme_and_subtheme_aliases (test_pipeline.RuleTests.test_theme_and_subtheme_aliases) ... ok
test_aggregate_mentions_equal_valid_rows (test_pipeline.SnapshotReconciliationTests.test_aggregate_mentions_equal_valid_rows) ... ok
test_bias_denominator_is_valid_rows_only (test_pipeline.SnapshotReconciliationTests.test_bias_denominator_is_valid_rows_only) ... ok
test_confidence_matches_status_and_opportunity_is_unscored (test_pipeline.SnapshotReconciliationTests.test_confidence_matches_status_and_opportunity_is_unscored) ... ok
test_source_review_text_is_untouched (test_pipeline.SnapshotReconciliationTests.test_source_review_text_is_untouched) ... ok
test_status_partition_is_complete (test_pipeline.SnapshotReconciliationTests.test_status_partition_is_complete) ... ok
test_valid_rows_have_exact_quotes_and_no_artifacts (test_pipeline.SnapshotReconciliationTests.test_valid_rows_have_exact_quotes_and_no_artifacts) ... ok

----------------------------------------------------------------------
Ran 33 tests in 0.285s

OK
```

### JavaScript workflow-node tests (`node workflows/tests/test_workflow_nodes.js`)
Result: **PASS**

```text
PASS Workflow keeps the 600-item cap, duplicate key, InstaHelp filter and output schemas
PASS Clean Reviews extracts IDs, deduplicates generic URLs and excludes earnings calls
PASS Parse Analysis recomputes repeat impact, severity and opportunity
PASS Parse Analysis severity respects explicit negation
PASS Parse Analysis captures explicit urgent negative future reliance without claiming churn
PASS Parse Analysis reconciles Ease of Use and Unresolved Repair to their main themes
PASS Parse Analysis keeps unresolved refrigerator repair primary over support refusal
PASS Parse Analysis maps Professional No-Show to Booking & Availability
PASS Parse Analysis marks unverified quotes Incomplete and forces Low confidence
PASS Parse Analysis replaces exact placeholders and marks the record Incomplete
PASS Parse Analysis downgrades confidence for any incomplete record
PASS Parse Analysis normalises aliases and grounds invented fields
PASS Parse Analysis collapses unresolved and support subtheme aliases
PASS Aggregate Results includes only Valid records and merges subtheme aliases
PASS Evidence Log resolves review IDs and emits all 25 columns
PASS Bias Analysis counts only valid sentiment and reports incomplete/failed separately
PASS Parse Analysis: real 'problem resurfaces' fridge review is Unresolved Repair with severity 4
PASS Parse Analysis: real no-show review keeps Booking & Availability, severity 4 and a grounded paraphrase
PASS Parse Analysis rejects a field supported only by one shared word
PASS Parse Analysis rejects a number that is not in the review
PASS Parse Analysis derives confidence from evidence, ignoring the model's High label
PASS Parse Analysis marks a record Incomplete when two or more fields are unsupported
PASS Parse Analysis labels self-reported repeat as customer-reported, not verified
PASS Parse Analysis: generic dissatisfaction is not a non-return signal and opportunity stays unscored
PASS Aggregate Results does not let a record the parser marked Incomplete into valid aggregates
PASS Every workflow Code node matches its maintained source file

All 26 workflow node tests passed
```

### Python compilation of 9 files
Result: **PASS**

```text
discovery-engine/dashboard/app.py
discovery-engine/scripts/audit_raw_dataset.py
discovery-engine/scripts/build_dashboard_data.py
discovery-engine/scripts/check_js_python_parity.py
discovery-engine/scripts/discovery_rules.py
discovery-engine/scripts/enrichment.py
discovery-engine/scripts/verify_protected_structures.py
discovery-engine/tests/test_pipeline.py
discovery-engine/workflows/scripts/build_final_workflow.py
OK
```

### JavaScript syntax validation of Code-node sources
Result: **PASS**

```text
syntax ok  discovery-engine/workflows/src/aggregate_results.js
syntax ok  discovery-engine/workflows/src/bias_analysis.js
syntax ok  discovery-engine/workflows/src/clean_reviews.js
syntax ok  discovery-engine/workflows/src/evidence_log.js
syntax ok  discovery-engine/workflows/src/parse_analysis.js
```

### JSON validation of 10 files
Result: **PASS**

```text
audit/originals/discovery-engine/workflows/Urban Company Customer Discovery Engine FINAL - PART 1 COMPLETE.json
audit/pre_final_originals/discovery-engine/workflows/Urban Company Customer Discovery Engine FINAL - PART 1 COMPLETE.json
audit/protected_baseline.json
discovery-engine/dashboard/data/public/latest_test_run_summary.json
discovery-engine/workflows/Urban Company Customer Discovery Engine FINAL - PART 1 COMPLETE.json
discovery-engine/workflows/archive/legacy_exports/Urban Company Customer Discovery Engine FINAL - PLACEHOLDER FIX.json
discovery-engine/workflows/archive/legacy_exports/Urban Company Customer Discovery Engine FINAL(Dec 1 at 20_19_33) (1).json
discovery-engine/workflows/archive/legacy_exports/Urban Company Customer Discovery Engine FINAL.json
discovery-engine/workflows/archive/legacy_exports/Urban Company Customer Discovery Engine REVISED v2.json
discovery-engine/workflows/archive/legacy_exports/Urban Company Customer Discovery Engine REVISED.json
all parse OK
```

### Protected-structure verification (`scripts/verify_protected_structures.py`)
Result: **PASS**

```text
PASS Node count and IDs [17 nodes]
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

### JS vs Python grounding parity (`scripts/check_js_python_parity.py`)
Result: **PASS**

```text
field checks: 880 | mismatches: 0
{'grounded': 256, 'rejected': 129, 'empty': 495, 'unverifiable': 0}
```

### Derived dashboard CSVs reproduce from the snapshot (rebuilt into a temp folder and compared)
Result: **PASS**

```text
Wrote derived dashboard data to /tmp/tmp79nl8q_2/public
Evidence: 110 processed | 96 eligible | 38 valid | 58 incomplete | 14 excluded
Aggregate groups: 9 | repeat (valid): {'Unclear': 37, 'Negative': 1}
Raw audit: 1611 collected | 1480 eligible | quick-service 129 | earnings 2
Quote status: {'verified': 65, 'unverified': 43, 'missing': 2}

All five derived files identical to committed copies (excluding generated_utc).
```

### Dashboard metric reconciliation (data layer)
Result: **PASS**

```text
evidence rows 110 = Valid 38 + Incomplete 58 + Excluded 14
metrics file: valid 38, incomplete 58, excluded 14, groups 9
aggregate rows 9; sum of Mentions 38
```

## Final handover re-run (2026-12-04)

Environment: Windows, Node v24.21.0, Python 3.14/3.15 with pandas present but unusable. No source, workflow JSON, data or schema files were modified in this pass; only documentation changed.

| Check | Result in final handover environment |
|---|---|
| JavaScript workflow-node tests (`node workflows/tests/test_workflow_nodes.js`) | **PASS — 26/26** |
| Python unit/regression tests | **Not run** — `ImportError: DLL load failed while importing timezones: An Application Control policy has blocked this file` from pandas |
| `scripts/verify_protected_structures.py` | **Not run** — requires pandas |
| `scripts/check_js_python_parity.py` | **Not run** — requires pandas |
| Derived dashboard CSV reproduction | **Not run** — requires pandas |
| Python source compilation | **Not run** — pandas import is the blocker, not syntax |
| Streamlit dashboard launch / AppTest | **Not run** — pandas unusable; Streamlit itself imports in Python 3.14 |
| Live n8n import/execution, Google Sheets read/write, Ollama calls, live dashboard refresh | **Not run** — no credentials or network execution in this environment |
| Human or semantic-model validation | **Not done** — no human labels or agreement rates exist |

The 26 Node tests are the only automated checks executed in the final handover environment. Everything in the build-environment section above remains historical evidence and must be described as such.

## Cleanup pass (2026-12-05)

This pass removed the two disconnected `Sample Reviews` / `Sample Reviews1` Set nodes, regenerated the workflow JSON, updated the protected baseline, added 21 regression tests, and aligned the JS/Python taxonomy and severity rules.

| Check | Result in cleanup pass |
|---|---|
| Workflow regeneration (`build_final_workflow.py`) | **PASS** - 15 nodes, 12 connection groups, 100,120 bytes |
| Workflow SHA-256 | `658C3B730536EBDFAD25FADA0C0A3C1F19D41A9F5F0B5FEF60E094391479E4B4` |
| JavaScript workflow-node tests | **PASS - 47/47** |
| Protected-structure verifier (`verify_protected_structures.py`) | **PASS** - 15 nodes; disconnected sample nodes absent; Sheets schemas 25/16/7 |
| Python source compilation of modified files | **PASS** |
| Python/pandas unit, parity and derived-CSV checks | **Not run** - Application Control blocks the pandas DLL |
| Live n8n, Google Sheets, Ollama, browser dashboard | **Not run** |

The 21 new Node tests cover the ten reconstructed review fixtures, six strict-quote cases, and five theme-allowlist cases. They run in addition to the 26 existing workflow-node tests.

### Ten-record before/after comparison

The "before" values are the legacy/derived fields in `dashboard_evidence.csv` (not a live run). The "after" values are the deterministic parser results asserted by the new fixtures.

| Review fixture | Before | After |
|---|---|---|
| Subscription price increase (`2e796528`) | Severity 0; all analytic fields empty | Severity 3; quote accepted; fields stay Not mentioned rather than invented |
| Refrigerator repair (`816c9168`) | Incomplete; only trigger grounded | Valid; need, expectation, trigger and unmet need grounded; severity 4 |
| Professional no-show (`0e2f8bf4`) | Valid; support fields already grounded | Valid; Booking & Availability / Professional No-Show; severity 4 preserved |
| Positive app ease of use (`e99e89e6`) | Incomplete on paraphrased quote | Still Incomplete / Low; paraphrase rejected; theme Convenience |
| Booking cancellation (`52ab4fb5`) | Valid; need/expectation/unmet need empty | Valid; grounded fields added; explicit reliance risk preserved |
| Poor customer support (`0397e6af`) | Incomplete; Service Experience / Unresolved Service | Valid; Customer Support / Poor Support Handling |
| Refund delay (`4eb106b9`) | Incomplete; Pricing & Transparency / Unexpected Charges | Valid; Customer Support / Refund Delay |
| Poor cleaning (`text_bk73my`) | Incomplete; Professional Quality / Poor Work Quality; severity 0 | Valid; Service Experience / Poor Work Quality; severity 3 |
| Unexpected charges (`64e9ba53`) | Valid; severity 3 | Valid; severity 3 preserved |
| Laptop overcharge (`20d5117f`) | Incomplete; Service Experience / Unresolved Repair | Valid; Service Experience / Poor Work Quality; severity 3 |

## Environment blocker detail

A fresh virtual environment (`%TEMP%\opencode\uctest`) and reinstall did not resolve the pandas import. Python 3.15 had no usable Streamlit. This is an Application Control policy on the machine, not a project dependency error. To reproduce the Python checks, run them on a machine that permits the pandas binary, following the commands in `README.md`.
