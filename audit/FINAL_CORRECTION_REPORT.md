> **Historical document.** Written during an earlier correction stage. Figures such as 57 Valid / 39 Incomplete / 12 groups are superseded by the final results
> (110-row snapshot: 38 Valid, 58 Incomplete, 14 Excluded, 9 aggregate groups). See `README.md` and `IMPLEMENTATION_NOTE.md` for current status.

# Final correction report — Urban Company Customer Discovery Engine

**Package:** `UrbanCompany_Part1_Final_Static_Audit.zip`  
**Working project:** `UrbanCompany_Part1_Corrected_Candidate`  
**Audit date:** 2026-12-03  
**Status:** Offline corrections implemented and regression-tested. No live n8n execution, Google Sheets writes, deployment or external LLM calls were performed.

## Executive summary

The uploaded project was corrected in place on a separate working copy. The original uploaded ZIP was not modified. The original project inventory contained 55 files. Twenty-four existing files were modified; no existing project files were removed or renamed. Original versions of all 24 modified files are preserved under `audit/originals/` in this package, and the baseline inventory is in `audit/BASELINE_FILE_INVENTORY_SHA256.txt`.

The n8n workflow architecture and Google Sheets contracts were preserved. Only maintained Code-node bodies and the Basic LLM Chain prompt were synchronized to the corrected source files. Dashboard structure and section names were retained; only explanatory labels and captions changed.

## Verified corrections

- Repeat signals distinguish personal future/stop decisions from explicit negative future-reliance warnings. The urgent-service warning is a stated risk signal, not verified churn. Generic dissatisfaction, “fed up with complaining,” and “6 km away I cannot come” remain Unclear.
- Professional No-Show maps to **Booking & Availability / Professional No-Show**; Ease of Use maps to **Convenience / Ease of Use**; unresolved refrigerator repair remains **Service Experience / Unresolved Repair** when support refusal is secondary.
- Quotes must be exact substrings of the original review. Invalid quotes and exact placeholder values are marked Incomplete; incomplete records do not enter valid theme aggregates.
- Severity is 0–4, includes explicit negation handling, and does not treat a bare price increase as a problem. Explicit overcharging, hidden/extra charges, charges above a quote, or a price increase explicitly described as unfair or made without notice remain eligible severity signals.
- Opportunity is not derived from severity or LLM confidence. It remains unscored because the current review evidence does not independently establish both 90-day repeat-booking impact and customer-side addressability. Valid theme frequency is available, but the other required dimensions are not.
- Dashboard derived files were rebuilt from the included source snapshot. No original review text or source IDs were rewritten.

## Corrected snapshot

| Measure | Recalculated result |
|---|---:|
| Processed snapshot | 110 |
| Eligible records | 96 |
| Valid | 57 |
| Incomplete | 39 |
| Excluded | 14 |
| Exact quote matches | 65 |
| Unverified quotes | 43 |
| Missing quotes | 2 |
| Valid-only aggregate groups | 12 across 6 themes |
| Aggregate mentions | 57 |
| Valid repeat signal: Unclear | 56 |
| Valid repeat signal: Negative stated future-reliance warning | 1 |
| Valid repeat signal: Positive / Mixed | 0 / 0 |
| Valid severity distribution 0 / 1 / 2 / 3 / 4 | 17 / 2 / 7 / 23 / 8 |
| Numeric opportunity scores | 0 |

The bias view uses 57 Valid records: 56 negative, 1 positive, 0 neutral. Public reviews are self-selected qualitative evidence; these figures do not measure actual 90-day retention or completed repeat bookings. The separate survey/interview response files described in the brief were not present in the uploaded ZIP and were not fabricated or merged.

## File-by-file change log

| File | Specific correction |
|---|---|
| `CANDIDATE_CORRECTION_LOG.md` | Appended final correction addendum; supersedes earlier repeat/severity/opportunity descriptions. |
| `README.md` | Updated current snapshot interpretation, taxonomy, run/evaluator notes and main workflow SHA-256/size. |
| `discovery-engine/AI_EVIDENCE_LOG.md` | Added final correction addendum with corrected severity/repeat/opportunity semantics and snapshot counts. |
| `discovery-engine/DASHBOARD_GUIDE.md` | Clarified negative future-reliance warnings, non-churn semantics and unscored opportunity. |
| `discovery-engine/DATA_DICTIONARY.md` | Updated field definitions, 0–4 severity, opportunity-unscored semantics and corrected counts. |
| `discovery-engine/FINAL_AUDIT_REPORT.md` | Appended a dated correction addendum; retained the historical audit. |
| `discovery-engine/METHOD_AND_LIMITATIONS.md` | Updated evidence boundaries, severity/repeat distributions and opportunity methodology. |
| `discovery-engine/WORKFLOW_GUIDE.md` | Aligned workflow descriptions with conservative repeat, taxonomy, severity and opportunity logic. |
| `discovery-engine/dashboard/README.md` | Updated local snapshot counts and evidence interpretation. |
| `discovery-engine/dashboard/app.py` | Changed only explanatory labels/captions for 0–4 severity, negative future reliance and unscored opportunity; dashboard structure retained. |
| `discovery-engine/dashboard/data/public/dashboard_analysis.csv` | Regenerated derived valid-only aggregates; opportunity scores are unavailable rather than severity-derived. |
| `discovery-engine/dashboard/data/public/dashboard_bias.csv` | Regenerated derived bias summary with corrected valid-only denominator and method note. |
| `discovery-engine/dashboard/data/public/dashboard_evidence.csv` | Regenerated derived evidence fields using corrected repeat, taxonomy, quote, severity and opportunity rules. |
| `discovery-engine/dashboard/data/public/dashboard_metrics.csv` | Regenerated derived metrics, including severity 0–4 and corrected repeat-signal counts. |
| `discovery-engine/scripts/audit_raw_dataset.py` | Aligned severity count generation to 0–4 and updated repeat-signal methodology notes. |
| `discovery-engine/scripts/discovery_rules.py` | Corrected taxonomy aliases, unresolved-repair primary issue override, urgent-reliance detection, conservative false-positive handling, negation-aware 0–4 severity, price-increase context, and unscored opportunity. |
| `discovery-engine/scripts/enrichment.py` | Passed review text into taxonomy reconciliation; excluded incomplete records from aggregates; removed severity-derived opportunity ranking; updated bias/metric notes. |
| `discovery-engine/tests/test_pipeline.py` | Added/updated regression coverage for urgent reliance, non-return false positives, taxonomy, severity negation/price increases, opportunity unscored and valid-only aggregation. |
| `discovery-engine/workflows/Urban Company Customer Discovery Engine FINAL - PART 1 COMPLETE.json` | Synced maintained Code-node source and prompt only; workflow nodes, IDs, connections, settings, Google Sheets parameters and credentials preserved. |
| `discovery-engine/workflows/src/aggregate_results.js` | Excludes invalid severity values above 4 and does not aggregate model/legacy opportunity scores. |
| `discovery-engine/workflows/src/evidence_log.js` | Uses “Not scored” rather than a fabricated numeric default for opportunity. |
| `discovery-engine/workflows/src/parse_analysis.js` | Aligned repeat, taxonomy, unresolved repair, quote/placeholder, severity and opportunity logic with Python. |
| `discovery-engine/workflows/src/prompt.txt` | Aligned LLM extraction instructions with evidence-only classification, 0–4 severity and unscored opportunity. |
| `discovery-engine/workflows/tests/test_workflow_nodes.js` | Added regression coverage for workflow cap/filter/schema preservation, explicit warning, false positives, taxonomy, placeholders, quote validation, aggregation and opportunity. |


## Tests and validation actually executed

| Validation | Result |
|---|---|
| Python unit tests: `python -B -m unittest discover -s discovery-engine/tests -v` | **17 passed** |
| JavaScript workflow tests: `node discovery-engine/workflows/tests/test_workflow_nodes.js` | **16 passed** |
| Python source compilation (all `.py` files under `discovery-engine`) | **Passed** |
| JavaScript syntax validation (`node --check` for workflow source and test `.js` files) | **Passed** |
| Main workflow JSON parsing | **Passed** |
| Workflow structure comparison | **Passed** — 17 nodes, 12 connection groups, node IDs/connections/settings unchanged |
| Google Sheets structure/mapping comparison | **Passed** — all Google Sheets nodes exactly equal to original; output schema counts 25 / 16 / 7 |
| Maintained JS source vs embedded n8n Code-node source | **Passed** — Parse Analysis, Aggregate Results, Evidence Log and prompt synchronized |
| Dashboard section/function structure comparison | **Passed** — existing sections and function inventory unchanged |
| Source data byte comparison | **Passed** — included original data/audit, golden-set and source snapshot files unchanged |
| Derived dashboard reconciliation | **Passed** — 110 processed; 57 Valid; aggregate mentions sum to 57; bias denominator 57 |
| ZIP integrity (`ZipFile.testzip`) | **Passed** — final archive checked; 84 entries, no corrupt members |

No tests were reported as passing without execution. The test suite is offline; it does not prove live n8n/Ollama/Google Sheets connectivity.

## Run instructions

### Streamlit dashboard (local CSV fallback)

1. Open a terminal in `discovery-engine/dashboard`.
2. Install the listed dependencies:

   ```bash
   python -m pip install -r requirements.txt
   ```

3. Launch:

   ```bash
   streamlit run app.py
   ```

The included local CSV snapshot is used as the fallback. Connected Google Sheets access remains read-only in the dashboard; refresh behaviour is the existing Streamlit rerun/reload behaviour, not a claim of automatic real-time refresh.

### n8n workflow (evaluator setup; not executed)

1. Import `discovery-engine/workflows/Urban Company Customer Discovery Engine FINAL - PART 1 COMPLETE.json` into the evaluator's n8n instance.
2. Configure the existing Google Sheets OAuth credential reference with access to the existing spreadsheet and the exact tabs/headers shown in `audit/PROTECTED_STRUCTURE_VERIFICATION.md`.
3. Configure the existing Ollama credential reference and local Ollama service. The prior model configuration is `qwen2.5:3b`; ensure that model is available locally before any authorised test run.
4. Preserve the `N8n-testdata`, `Evidence_Log`, `Analysis_Results`, and `Bias_Analysis` tabs and their existing mappings. Do not rename/reorder headers.
5. Before a future authorised live run, back up output tabs and account for the existing append-style output behaviour; repeated runs can create duplicate output rows.

**No live run is authorised by this correction.** Do not execute the workflow or write to Google Sheets as part of this handoff.

## Remaining limitations

- No transaction-level booking data is included; actual 90-day repeat-booking rate cannot be calculated.
- The current public-review snapshot contains 110 processed records, not a complete 600-record execution. The workflow's 600-item cap remains unchanged and truncation must be disclosed on a full run.
- Public review sentiment is self-selected and is not representative of the customer population.
- Opportunity scores remain unavailable until metric impact and addressability can be evidenced; do not substitute severity or model confidence.
- The uploaded ZIP did not include the separate survey/interview response dataset described in the assignment brief.
- No live Google Sheets, n8n or Ollama execution was performed; no browser-based Streamlit smoke test was performed.
