> **Historical snapshot — superseded by the December 4 final packaging cleanup.** This report describes the earlier 17-node workflow before the two disconnected sample fixture nodes were removed. The current workflow has 15 operational nodes; see `WORKFLOW_GUIDE.md`, `TEST_REPORT.md`, and `FINAL_PROTECTED_STRUCTURE_VERIFICATION.md` for current release facts.

> **Historical document.** Written during an earlier correction stage. Figures such as 57 Valid / 39 Incomplete / 12 groups are superseded by the final results
> (110-row snapshot: 38 Valid, 58 Incomplete, 14 Excluded, 9 aggregate groups). See `README.md` and `IMPLEMENTATION_NOTE.md` for current status.

# Final Audit Report

Audit date: 2026-12-03
Project: Urban Company 90-Day Repeat Booking Discovery Engine
Repository: `<project-root>`
Mode: offline workflow rebuild, local dashboard implementation, raw-data audit, derived-data build, and tests
Final status: **Static candidate only; external verification outstanding**. The final workflow JSON and source Code nodes are statically checked and regression-tested. The dashboard code compiles and its data pipeline is unit-tested, but the current candidate has not been browser-launched or AppTest-verified. Live n8n/Google Sheets/Ollama execution is not available in this environment, and the full 1,480-record run is still pending.

## Scope

This audit covered:

1. The original workflow backup and prior revisions.
2. The corrected Part 1 workflow and its five Code nodes.
3. The raw 1,611-row review workbook.
4. The 110-row processed Evidence Log snapshot.
5. The Streamlit dashboard and its data enrichment.
6. Derived dashboard CSVs and audit outputs.
7. JavaScript and Python tests.
8. Documentation and data-handling caveats.

No live n8n execution, Google Sheets access, credential access, deployment, or git commit was performed.

## Files created or changed

| File | Change |
|---|---|
| `README.md` | Updated with corrected Part 1 status and counts |
| `.gitignore` | Added ZIP, node modules, and test-cache patterns |
| `discovery-engine/workflows/src/*.js` | Authoritative Code-node sources |
| `discovery-engine/workflows/src/prompt.txt` | Authoritative prompt source |
| `discovery-engine/workflows/scripts/build_final_workflow.py` | Builds/validates the corrected workflow JSON |
| `discovery-engine/workflows/Urban Company Customer Discovery Engine FINAL - PART 1 COMPLETE.json` | Corrected workflow |
| `discovery-engine/workflows/tests/test_workflow_nodes.js` | 8 JavaScript node tests |
| `discovery-engine/scripts/discovery_rules.py` | Shared Python deterministic rules |
| `discovery-engine/scripts/enrichment.py` | Dashboard enrichment/aggregation/metrics/sources |
| `discovery-engine/scripts/audit_raw_dataset.py` | Raw/processed audit |
| `discovery-engine/scripts/build_dashboard_data.py` | Derived dashboard data builder |
| `discovery-engine/data/audit/*.csv` | Audit outputs |
| `discovery-engine/dashboard/data/public/dashboard_*.csv` | Derived dashboard data |
| `discovery-engine/tests/test_pipeline.py` | 16 Python pipeline tests |
| `discovery-engine/dashboard/app.py` | Quality filter, funnel, KPIs, deterministic fields, corrected bias, tab captions |
| `discovery-engine/dashboard/requirements.txt` | Added `openpyxl` |
| Documentation files | Updated method, dictionary, workflow, dashboard, AI evidence, audit |

The original unredacted CSVs, original workflow backup, and existing public base CSVs were not overwritten.

## Data and workflow preservation

### Workflow hashes

| File | SHA-256 |
|---|---|
| Original backup | `892E9772CE941DBF1A47D1B2736B1B162518B020D2DF0F32CD0D8A2610ECF923` |
| Revised v1 | `F07D04DF3C5830C98AF068EEC8368B915CB874ED7DFF3ABC1D8BB491724BCA8F` |
| Revised v2 | `D5D95638181278D9D439D2968883814026EA31F789EC749997154CA68B05DE54` |
| Prior final | `49C891CDE9E8876EB44CA70AC19F2607026CB2F16FB894A595DADA7E7A14B0C0` |
| **Corrected Part 1** | **`7079E034BA52E98928BAF1E97264F9930AD290FD05681884D2C09B249F4702BA`** |

Corrected file size: 92,344 bytes (UTF-8, LF line endings). Structure: 17 nodes, 12 connection groups, Limit 600, 7 quick-service patterns.

### Research data hashes

| File | SHA-256 |
|---|---|
| `dashboard/data/evidence_log.csv` | `4CBE7CC43213D97FD4E254572AFED8F231C6FDBE267301A4CAC026B397E0EE9A` |
| `dashboard/data/analysis_results.csv` | `E9319AE653A970FEE32A29F4338A6BF9E088E3AD121165387913AE3640BEAC13` |
| `dashboard/data/public/evidence_log.csv` | `7A4CFC731FE38ACADF151606A1893EEA7D3E6AFD39B1062CC92E2EF2D8C169CE` |
| `dashboard/data/public/analysis_results.csv` | `E9319AE653A970FEE32A29F4338A6BF9E088E3AD121165387913AE3640BEAC13` |

The original base files are unchanged. Derived `dashboard_*.csv` files were added alongside them.

## Workflow audit results

| # | Check | Result | Evidence |
|---:|---|---|---|
| 1 | Corrected workflow JSON is valid | Pass | Parsed successfully; 17 nodes, 12 connection groups |
| 2 | Entry point retained | Pass | Manual trigger present |
| 3 | Node IDs, names, types, positions retained | Pass | 17 nodes preserved; key IDs unchanged |
| 4 | Connections retained | Pass | 12 connection groups |
| 5 | All node references resolve | Pass | No broken source/target references |
| 6 | Google Sheets configuration retained | Pass | Spreadsheet ID, tabs, mappings, credential refs preserved |
| 7 | Actual input tab documented | Pass | `N8n-testdata` (gid 1698001478), not `Test_Reviews` |
| 8 | Five Code nodes syntactically valid | Pass | `node --check` on all five |
| 9 | Quick-service filter covers variants | Pass | 7 patterns; 129 raw matches on Title + Review |
| 10 | Earnings-call exclusion | Pass | 2 raw records excluded |
| 11 | Limit raised | Pass | 600, replacing hardcoded 150 |
| 12 | Unverified quotes flagged | Pass | Conservative dashboard proxy: eligible + exact quote + canonical theme/sentiment + subtheme + High/Medium confidence + blank HumanReviewFlag; otherwise Incomplete |
| 13 | Confidence downgraded | Pass | Non-Valid rows get `Low` |
| 14 | Human-review flags populated | Pass | Incomplete/Excluded rows flagged |
| 15 | Repeat-booking deterministic | Pass | LLM repeat fields ignored; first-person rule used |
| 16 | Severity deterministic | Pass | LLM severity ignored; figurative injury false positives fixed |
| 17 | Opportunity deterministic | Pass | Severity mapping plus suggestion check |
| 18 | Aggregate Valid-only | Pass | Incomplete/Excluded records excluded |
| 19 | Bias Valid-only | Pass | Corrected 57-record view |
| 20 | Theme/subtheme aliases | Pass | Fragmentation reduced in Parse, Aggregate, and Python |
| 21 | Artifact handling | Pass | `REPLACE`/`REPEAT:` cleaned in derived fields |
| 22 | Verified quotes only in aggregate | Pass | Maximum three, exact dedupe |
| 23 | No secrets or unexpected calls | Pass | No HTTP/Webhook nodes; placeholders only |
| 24 | Manual trigger only | Pass | `active: false` |
| 25 | Node tests | Pass | 9/9 |

## Defects corrected

- Aggregate Results included Incomplete records; it now uses Valid only.
- Bias Analysis included Incomplete records; it now uses Valid only.
- Parse Analysis trusted the LLM repeat-booking field; it now recomputes deterministically.
- Unverified quotes retained High confidence; non-Valid rows now get Low confidence.
- Trustpilot generic URLs collapsed distinct reviews; review IDs are preserved.
- Clean Reviews did not exclude earnings-call records; it now does.
- InstaHelp filtering missed Insta Maid / Insta Active; the regex now covers all quick-service variants.
- Limit and Bias used hardcoded values; Limit is now 600 and bias uses the actual processed set.
- Figurative “robbery”/“bleeding money” were treated as severity 5; they now are not.
- Subtheme fragmentation was reduced with alias maps.
- `REPLACE` artifacts could reach aggregate lists; derived fields now clear them.

## Raw data audit results

| Metric | Value |
|---|---:|
| Raw rows | 1,611 |
| Earnings-call records | 2 |
| Quick-service records | 129 |
| Eligible customer feedback | 1,480 (91.87%) |
| Duplicate review IDs (extra) | 0 |
| Exact-text/source/date repeat rows | 63 (38 extra) |
| Non-ASCII rows (any character) | 176 |
| Non-ASCII letter rows | 0 |
| Devanagari rows | 0 |
| Other non-Latin script rows | 0 |
| Hinglish heuristic rows | 8 |
| Mean rating | 3.29 |
| 1★ / 2★ / 3★ / 4★ / 5★ | 613 / 49 / 47 / 61 / 839 |
| Date range | 2018-06-06 to 2026-11-26 |
| Review characters (min / median / mean / max) | 2 / 167 / 265.81 / 2,385 |

The prior “2 duplicate records” and “15 non-ASCII / ~4 Hinglish” figures were not reproduced. The audit uses 0 duplicate review IDs and the language counts above.

## Processed snapshot results

| Metric | Value |
|---|---:|
| Processed rows | 110 |
| Eligible processed | 96 |
| Excluded processed | 14 |
| Valid | 57 |
| Incomplete | 39 |
| Quote verified / unverified / missing | 65 / 43 / 2 |
| Valid sentiment (negative / positive / neutral) | 56 / 1 / 0 |
| Valid repeat (Unclear / Negative / Positive / Mixed) | 57 / 0 / 0 / 0 |
| Valid severity 0 / 1 / 2 / 3 / 4 / 5 | 16 / 2 / 7 / 24 / 7 / 1 |
| Corrected aggregate groups | 12 |
| Legacy Bias_Analysis total | 109 |

The full 1,480-record run is pending. The processed snapshot is not evidence of 500+ processed records.

## Dashboard audit results

Implemented:

- Derived-data loading with fallback to `evidence_log.csv` plus in-memory enrichment.
- Evidence-quality filter defaulting to Valid only.
- KPI cards for raw 1,611, eligible 1,480, processed 110, Valid 57, Incomplete 39, Excluded 14, 12 subtheme groups, and current view.
- Funnel chart distinguishing offline raw/eligible counts from snapshot processed/valid counts.
- Corrected Valid-only aggregate and bias views.
- Deterministic repeat/severity/opportunity fields in the evidence tab.
- Legacy LLM fields shown for comparison.
- Quote integrity, source coverage, field completeness, and corrected caveats.
- Read-only Google Sheets refresh path retained; empty Analysis_Results/Bias_Analysis tabs are accepted if headers exist; live access not verified.
- Local and live aggregate/bias/metrics are recomputed from the same enriched evidence to prevent stale CSV aggregates drifting from Valid counts.
- Validity is a conservative proxy because the fixed 25-column Evidence_Log does not store internal analysisStatus or missing-key diagnostics.

Preserved:

- Existing Streamlit visual design and five tabs.
- Review-level filters, original review text, and CSV export.
- No spreadsheet write path.
- No workflow modification on a live instance.

## Tests performed

| Test | Result |
|---|---|
| `node --check` on five Code-node sources | Pass |
| JavaScript node tests | 9/9 pass |
| Python pipeline tests | 16/16 pass |
| `python -m py_compile` on app and scripts | Pass |
| Streamlit AppTest / browser launch | Not run for this candidate; Streamlit unavailable in the build environment |
| Default Valid filter | 57 records |
| All-quality filter | 110 records |
| Workflow JSON parse | Pass |
| Workflow structure | 17 nodes, 12 connection groups |
| Corrected workflow SHA-256 | Pass |
| Audit artifact counts | Pass |
| Derived aggregate artifact scan | No `REPLACE`/`REPEAT:` in SampleQuotes |
| No local secrets file | Pass |
| `.gitignore` checks | Pass |

## Remaining issues and recommendations

1. **Run the full workflow offline or in a controlled n8n instance** to process all 1,480 eligible records. Do not claim 500+ processed until that run exists.
2. **Configure read-only Google Sheets auth** before claiming live refresh works.
3. **Human-validate deterministic repeat/severity/opportunity rules** on a labelled sample.
4. **Review the 39 Incomplete records** before treating any unverified quote as evidence.
5. **Reconcile the legacy Bias_Analysis total (109)** with the corrected Valid-only view (57) using run logs.
6. **Resolve append-only duplicate risk.** There are no run identifiers; live deduplication is best-effort.
7. **Keep unredacted CSVs and credentials out of git.**
8. **Commit only when explicitly approved.**

## Final assessment

The corrected Part 1 workflow is structurally intact, validated offline, and materially safer than the prior version: it excludes out-of-scope records, verifies quotes, uses deterministic repeat/severity/opportunity rules, and aggregates only Valid evidence. The dashboard data pipeline is statically tested and recomputes derived views consistently; current browser rendering remains unverified.

The project is ready for local review and a controlled full run. Live Google Sheets refresh and full 1,480-record processing remain pending.


## Final correction addendum — 2026-12-03

This addendum supersedes earlier descriptions where they conflict:

- Generic dissatisfaction such as “fed up with complaining” or “fed up with Urban Company” is not a negative repeat/non-return signal. A clear personal stop/switch decision or an explicit negative future-reliance warning is required. “6 km away I cannot come” remains Unclear.
- The explicit urgent-reliance warning is captured as a stated negative risk, not verified churn or actual 90-day non-return.
- Professional No-Show maps to Booking & Availability; Ease of Use maps to Convenience; unresolved repair remains the primary Service Experience issue when support refusal is secondary.
- Severity is 0–4, handles explicit negation, and does not score a bare price increase as a problem.
- Opportunity is unscored; severity and model confidence are not substitutes for valid theme frequency, 90-day metric impact and customer-side addressability.
- Current offline regression suite: 17 Python tests and 16 JavaScript workflow-node tests pass. No live n8n execution or Google Sheets writes were performed.

## Addendum — 6 December 2026 offline raw-workbook refresh

A fresh audit was run against the user's `Urban Company Reviews.xlsx` source workbook after the original static audit. It confirmed 1,611 raw rows, 2 earnings-call exclusions, 129 quick-service exclusions and 1,480 eligible customer-feedback rows. No duplicate review IDs were found; 38 extra exact-text/source/date repeats were retained because the review IDs were distinct. The source workbook is not bundled in the repository.

The full details are in [`OFFLINE_RAW_DATASET_AUDIT_2026-12-06.md`](OFFLINE_RAW_DATASET_AUDIT_2026-12-06.md). This audit did **not** run the LLM or n8n. The dashboard's derived CSVs were refreshed to reflect the newly audited raw counts while retaining the existing 110-row processed snapshot (38 Valid, 58 Incomplete, 14 Excluded). Its workflow status remains “full run pending”.

A deterministic severity-rule gap for explicit price-increase phrasing (“increased the price by …” / “increased the price after … from … to …”) was corrected in the JavaScript parser and Python mirror, with regression cases added. All 42 Python tests, 88 JavaScript tests, 880 JS/Python parity checks, compile checks and protected-structure checks passed after this correction. This is a rule correction, not proof of live LLM accuracy.
