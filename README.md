# Urban Company Customer Discovery Engine

AI-assisted analysis of public Urban Company customer feedback, built for a NextLeap Product Management graduation assignment.

**Strategic objective:** increase the percentage of customers who book another service within 90 days of a completed booking
(first completed booking in a month, core categories only; InstaHelp quick-service excluded; redos, warranty claims and refunded bookings do not count).

**What the engine does:** reads public reviews, extracts customer needs, triggers, pain points, expectations, unmet needs, alternatives and
repeat-booking / non-return signals, validates every extracted field against the original review, and aggregates only validated records into themes
for the dashboard.

> **Evidence boundary.** Public reviews are qualitative evidence. They cannot establish actual 90-day retention or completed-booking behaviour without
> transaction data. A review saying "I booked again" is a *customer-reported* statement, never a transaction-verified booking. A warning such as
> "Don't rely on Urban Company if you need a service urgently" is a *stated risk*, not verified churn. Opportunity is **not numerically scored**,
> because the data cannot independently support metric impact and customer-side addressability.

## Architecture

```text
Google Sheet "N8n-testdata" (input)
  -> Clean Reviews -> Remove Duplicates -> Filter InstaHelp -> Limit (600)
  -> Basic LLM Chain (Ollama, qwen2.5:3b, temperature 0)
  -> Parse Analysis   (deterministic validation: exact quotes, field grounding, taxonomy, severity, repeat rules, derived confidence)
  -> Aggregate Results -> Google Sheet "Analysis_Results"   (16 columns, Valid records only)
  -> Evidence Log      -> Google Sheet "Evidence_Log"       (25 columns, every record incl. Incomplete)
  -> Bias Analysis     -> Google Sheet "Bias_Analysis"      (7 columns, Valid records only)

Streamlit dashboard (read-only): local CSV snapshot by default, optional Google Sheets refresh.
```

The language model only proposes. Repeat/non-return signals, severity, taxonomy reconciliation, quote verification, field grounding and confidence are
computed by deterministic code in `Parse Analysis` and mirrored in `scripts/discovery_rules.py` so the offline pipeline and dashboard apply identical rules.
Recognized subthemes are checked for source-text cues, and a quote for a recognised subtheme must itself contain the configured evidence cue without contradicting selected explicit-negation checks. Exact quotes for free-form subthemes are retained only with Incomplete / human-review status because quote-to-label relevance cannot be machine-verified. Sentiment remains an LLM-classified interpretive field: the parser deliberately does not apply keyword-only
contradiction rejection because negation and mixed clauses can create false positives. Sentiment therefore requires human spot-checking. Unsupported subthemes and fields
are marked Incomplete (and excluded from valid aggregates) rather than being silently accepted. Poor Work Quality and Incomplete Work map to Service Experience,
while professional conduct/behaviour remains Professional Quality. These are conservative rule-based checks, not human or semantic-model verification.
The model is **Ollama (`qwen2.5:3b`)**; no Gemini or other cloud API key is used or required.

## Repository layout

```text
README.md  EVALUATOR_GUIDE.md  IMPLEMENTATION_NOTE.md  TEST_REPORT.md  SUBMISSION_CHECKLIST.md  FINAL_PROTECTED_STRUCTURE_VERIFICATION.md
audit/                      history of earlier correction stages + protected_baseline.json (used by the verifier)
discovery-engine/
  workflows/                n8n workflow JSON, src/*.js (Code-node sources), prompt.txt, tests/, build script, archive/
  scripts/                  discovery_rules.py, enrichment.py, build_dashboard_data.py, build_analysis_provenance.py, verify_final_outputs.py, rule_based_analysis.mjs, audit_raw_dataset.py, verify_protected_structures.py
  dashboard/                Streamlit app, requirements.txt, data/public/*.csv (snapshot + derived datasets)
  sample_input/             8 real reviews in the input-tab format for a safe test run
  data/audit/               Historical audit outputs plus dated offline raw-workbook refresh
  tests/                    Python tests
  *.md                      METHOD_AND_LIMITATIONS, AI_EVIDENCE_LOG, DATA_DICTIONARY, WORKFLOW_GUIDE, DASHBOARD_GUIDE, ...
```

## Quick start

### 1. Run the offline tests (no accounts, no network)
Requires Python 3.12+ with `pandas`, and Node.js 18+.
```bash
cd discovery-engine
python -m unittest discover -s tests -v
node workflows/tests/test_workflow_nodes.js
python scripts/verify_protected_structures.py
```

### 2. Launch the dashboard (local CSV, no credentials)
```bash
cd discovery-engine/dashboard
python -m venv .venv
source .venv/bin/activate            # Windows: .\.venv\Scripts\activate
python -m pip install -r requirements.txt
python -m streamlit run app.py       # opens http://localhost:8501
```
To rebuild the derived dashboard CSVs after changing `dashboard/data/public/evidence_log.csv`:
`python discovery-engine/scripts/build_dashboard_data.py`, then restart or rerun the app. Set `UC_DATA_DIR` to point the app at another data folder.
The dashboard does **not** auto-refresh: local data reloads when the app reruns; Google Sheets data reloads only via the sidebar **Refresh from Google Sheets** button.

### 3. Run the workflow in n8n
See [`EVALUATOR_GUIDE.md`](EVALUATOR_GUIDE.md) for the complete, safe procedure. In short:
1. Import `discovery-engine/workflows/Urban Company Customer Discovery Engine FINAL - PART 1 COMPLETE.json` (n8n -> Workflows -> Import from file).
2. Create your **own copy** of the spreadsheet with the four tabs and exact headers listed in the evaluator guide; put `sample_input/n8n_testdata_sample_8_real_reviews.csv` in `N8n-testdata`.
3. Re-select the Google Sheets credential on the four Sheets nodes and point each at your copy (this changes only your imported copy).
4. Create an Ollama credential (base URL reachable from n8n) and run `ollama pull qwen2.5:3b`.
5. Execute manually. Output nodes **append**; clear or back up output tabs between runs.

## Credentials and configuration (nothing secret is stored in this repository)

| Where | Item | Notes |
|---|---|---|
| n8n | Credential type *Google Sheets OAuth2 API* (workflow references one named "Google Sheets account") | Create in your own n8n; never commit tokens |
| n8n | Credential type *Ollama API* (named "Ollama account") | Base URL e.g. `http://localhost:11434`; from Docker use a host-reachable address |
| Dashboard (optional live refresh) | `GOOGLE_SHEETS_SPREADSHEET_ID`; one of `gcp_service_account` (in `.streamlit/secrets.toml`), `GOOGLE_SERVICE_ACCOUNT_JSON`, `GOOGLE_APPLICATION_CREDENTIALS` | Read-only service account; secrets files are git-ignored |
| Dashboard | `UC_DATA_DIR` (optional) | Folder holding the CSV files |

## Input data format
Input tab `N8n-testdata`; columns read by `Clean Reviews`: `Title`, `Review`, `Review URL`, `Rating`, `Source`, `Date`
(optional `Review ID`). Review ID is taken from `Review URL` (`reviewId=` parameter) when present, otherwise a stable hash. Earnings-call rows, InstaHelp
(quick-service) reviews and duplicate IDs are removed; at most 600 records reach the model.

## Evidence validation (summary; details in `METHOD_AND_LIMITATIONS.md`)
- **Exact and relevant quotes:** `EvidenceQuote` must be an exact continuous substring of the original review. For recognised subthemes, the excerpt must also contain the configured evidence cue and must not contradict selected explicit-negation checks. Invalid quotes become `Not mentioned`; unrelated exact quotes for recognised subthemes are discarded. Exact quotes for free-form subthemes are retained for review but the record is marked Incomplete because relevance cannot be machine-verified.
- **Field grounding:** each analytic field (need, expectation, trigger, pain point, experience, unmet need, alternative, segment) is kept only if its content
  concepts are supported by the review text (stems plus a small equivalent-word list allow paraphrase; one shared word is not enough; numbers must appear in the review).
  Unsupported values become `Not mentioned`; two or more unsupported fields make the record Incomplete.
  **This is approximate rule-based validation. It is not human validation and not a semantic model, and it needs human spot-checking.**
- **Confidence:** derived from validated evidence only (Low = not Valid; High = no rejected fields and at least two grounded fields; otherwise Medium). The model's own label is ignored.
- **Severity:** deterministic 0-4 with negation handling. **Repeat signals:** conservative personal-behaviour rules; generic dissatisfaction is not a non-return signal.
- Only **Valid** records feed `Analysis_Results` and `Bias_Analysis`. Incomplete records stay visible in `Evidence_Log`.

## Part 1 completion status (8 December 2026)

The 110-row legacy snapshot has been replaced by a full reconciliation of all
1,480 eligible reviews. Analysis ran in two stages outside n8n:

1. **OpenCode LLM runner** (`workflows/scripts/run_opencode_analysis.py`) — the
   original analysis path, checkpointed batch by batch. Its free-model quota was
   exhausted after **370** reviews.
2. **Deterministic rule-based pass**
   (`scripts/rule_based_analysis.mjs`) — the remaining **1,110** reviews, using
   the taxonomy evidence patterns read verbatim out of the unchanged parser.
   These records are labelled `Deterministic rule-based` per review and are not
   LLM analyses.

The resumed/rule-based records were rendered through the existing
`render_from_checkpoint.mjs` → `parse_analysis.js` pipeline, so every validation
rule (exact quotes, canonical taxonomy, subtheme evidence, sentiment
contradiction checks, derived severity/repeat/confidence) is unchanged.

| Item | Value |
|---|---|
| Raw workbook rows (offline audit, 6 Dec 2026; source workbook not bundled) | 1,611 |
| Eligible customer-feedback reviews | **1,480** |
| Individually analysed | **1,480** — 370 LLM (OpenCode) + 1,110 deterministic rule-based |
| Pending / not individually analysed | 0 |
| Evidence_Log rows | **1,480** (no duplicates, no dropped records) |
| Valid (unchanged Parse Analysis rules) | **1,215** |
| Incomplete (retained for audit, excluded from aggregates) | **265** |
| Excluded (earnings-call / quick-service) | 0 |
| Quote integrity | 1,347 exact substrings, 0 non-exact, 133 empty (all Incomplete) |
| Aggregate | **20 subtheme groups across 9 themes, 1,215 mentions** |
| Valid sentiment | 807 Positive, 562 Negative, 108 Mixed, 3 Neutral |

`Other / General Experience` accounts for 945 of the 1,215 valid records: those
reviews contain no specific evidence for any canonical subtheme (most are very
short generic comments). Treat that bucket as "no specific theme found", not as
a discovered theme, and as the priority queue for a future LLM re-analysis with
the unchanged prompt.

Full numbers, per-item checks and limitations:
[`discovery-engine/AUDIT_RECONCILIATION_2026-12-08.md`](discovery-engine/AUDIT_RECONCILIATION_2026-12-08.md).
Reproduce them with `python scripts/verify_final_outputs.py` (exits non-zero if
any reconciliation check fails).

What was **not** executed: the n8n workflow itself (it still uses Ollama), live
Google Sheets writes, and any transaction/retention data. The dashboard reads
static CSVs regenerated from the checkpoint; it is not a live Sheets view.

## AI quality evaluation (offline retrospective benchmark)

A 50-case benchmark is included at `discovery-engine/golden_set/manual_benchmark_50_real_reviews.csv` (44 Google Play + 6 Apple App Store reviews from the existing 110-row snapshot). It contains expected theme, subtheme, sentiment, an exact evidence anchor and a short rationale. The labels are assistant-authored and require independent human adjudication before being treated as a formal gold standard.

**Correlation safety:** Parse Analysis requires an unambiguous n8n `pairedItem` link before it will associate an LLM response with a source review. It then checks the model-echoed `reviewId` against that linked source. It never falls back to array position; missing or ambiguous links are quarantined as Incomplete. This fail-closed behaviour is covered by offline tests, but a small live n8n test is still needed to confirm that the installed n8n/Basic LLM Chain version propagates `pairedItem` as expected.

The offline comparison of the stored historical Evidence Log against those labels produced **62% theme**, **36% subtheme** (after existing alias normalisation), **94% sentiment**, and **54% exact quote-substring** matches. These are retrospective saved-output comparisons, not live-model accuracy. 39/50 cases have at least one mismatch. No unsupported-inference rate is claimed.

Ollama was unavailable during this package verification, so no live model inference was run. The 6 Dec prompt refinement reduces duplicated sentiment/retention instructions and gives more direct guidance for exact quote copying, explicit improvement suggestions, and the existing deterministic price-increase severity rule. It retains the existing taxonomy distinctions and all 20 JSON output keys in their original order. The source prompt is synchronized with the embedded workflow and static checks, but the effect on actual model accuracy remains unmeasured until the same five-review n8n/Ollama test is rerun. See `PROMPT_REFINEMENT_2026-12-06.md`, `TEST_REPORT.md` and `discovery-engine/METHOD_AND_LIMITATIONS.md`.

Run the retrospective evaluation with:
```bash
cd discovery-engine
python scripts/evaluate_manual_benchmark.py
```

## How to view the Evidence Log
Dashboard *Voice of customer* tab (filters, quote check, export); the `Evidence_Log` tab of your Google Sheet after a run; or `dashboard/data/public/dashboard_evidence.csv` (all 1,480 rows with status and analysis method).

## Troubleshooting
| Symptom | Fix |
|---|---|
| n8n cannot reach Ollama | In Docker, `localhost` is the container; use the host address in the Ollama credential. Confirm `ollama list` shows `qwen2.5:3b`. |
| Google Sheets nodes error / "document not found" | The JSON points at the author's private spreadsheet. Re-select your own copy on all four Sheets nodes. |
| Output has duplicate rows | Output nodes append. Clear or back up output tabs before re-running. |
| Evidence_Log shows many Incomplete rows | Expected for small local models: unverified quotes or unsupported fields. See `HumanReviewFlag`. |
| Dashboard shows "Using local CSV" after refresh | Live refresh failed or is not configured; check secrets and that the service account has read access. |
| `streamlit` not found / pandas build errors | Use Python 3.12 or 3.13 inside the venv and reinstall `requirements.txt`. |
| Tab header mismatch in dashboard live view | Output tab headers must match the schema exactly (see evaluator guide). |

## Known limitations
- No live n8n, Google Sheets, Ollama or browser execution has been performed for this package; verification is offline (see `TEST_REPORT.md`).
- No public workflow deployment exists. The repository alone does not satisfy a "testable link" requirement (see `EVALUATOR_GUIDE.md`).
- The 50-case assistant-authored benchmark needs independent human adjudication; the separate 20-review annotation template remains unlabelled. The retrospective score is not live-model accuracy.
- Opportunity is unscored. Survey/interview data is not part of this repository.
- Raw-workbook audit files under `data/audit/` are historical and cannot be regenerated here.

## Documentation
`EVALUATOR_GUIDE.md`, `IMPLEMENTATION_NOTE.md`, `FINAL_CHANGELOG.md`, `TEST_REPORT.md`, `discovery-engine/OFFLINE_RAW_DATASET_AUDIT_2026-12-06.md`, `AI_QUALITY_EVALUATION.md`, `SUBMISSION_CHECKLIST.md`, `FINAL_PROTECTED_STRUCTURE_VERIFICATION.md`,
`discovery-engine/`: `METHOD_AND_LIMITATIONS.md`, `AI_EVIDENCE_LOG.md`, `DATA_DICTIONARY.md`, `WORKFLOW_GUIDE.md`, `DASHBOARD_GUIDE.md`, `RUN_READINESS_CHECKLIST.md`.
