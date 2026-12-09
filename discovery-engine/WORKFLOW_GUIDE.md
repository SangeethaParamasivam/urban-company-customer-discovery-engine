# Workflow Guide

## Corrected Part 1 file

`discovery-engine/workflows/Urban Company Customer Discovery Engine FINAL - PART 1 COMPLETE.json`

| Item | Value |
|---|---|
| SHA-256 | `D25C95782E4DAFC32A64397B4F47F3007C9588F4A3643F3C9ED23C797F7D5065` |
| Size | 108,905 bytes (UTF-8, LF) |
| Nodes | 15 operational nodes (2 disconnected sample fixtures removed) |
| Connection groups | 12 |
| Limit value | 600 |
| Quick-service patterns | 7 |

The two disconnected sample fixture nodes (`Sample Reviews` and `Sample Reviews1`) were removed from the active workflow. The Parse Analysis validator now uses stricter issue-specific evidence patterns, and the Basic LLM Chain prompt includes explicit clause-level sentiment guidance for negation, historical wording and mixed evaluations. The remaining 15 operational nodes were built and node-tested offline. It was not imported, executed, deployed, or modified on a live n8n instance. Existing node identities, positions, connections, Google Sheet ID, tab mappings, and credential references are preserved.

## Flow

```text
When clicking "Execute workflow"
-> Get row(s) in sheet (N8n-testdata)
-> Clean Reviews
-> Remove Duplicates
-> Filter quick-service
-> Limit (600)
-> Basic LLM Chain
-> Parse Analysis
-> Aggregate Results -> Analysis_Results
-> Evidence Log -> Evidence-Log
-> Bias Analysis -> Bias_Analysis
```

The Ollama Chat Model connects to the Basic LLM Chain as its language model.

## Nodes

| Node | Type | Role |
|---|---|---|
| When clicking "Execute workflow" | Manual trigger | Manual execution entry point |
| Clean Reviews | Code | Normalise source rows, combine Title + Review, derive stable review IDs |
| Get row(s) in sheet | Google Sheets | Read input rows from `N8n-testdata` |
| Remove Duplicates | Remove Duplicates | Deduplicate by `reviewId` |
| Parse Analysis | Code | Validate LLM JSON, apply deterministic rules, assign quality status |
| Aggregate Results | Code | Build Valid-only theme/subtheme aggregates and verified sample quotes |
| Evidence Log | Code | Shape one row per analysed review |
| Analysis_Results | Google Sheets | Append aggregate rows |
| Evidence-Log | Google Sheets | Append review-level rows |
| Bias Analysis | Code | Build a Valid-only processing and sentiment-bias summary |
| Bias_Analysis | Google Sheets | Append the bias summary |
| Ollama Chat Model | Ollama chat model | `qwen2.5:3b`, temperature 0, 8192 context |
| Basic LLM Chain | LLM chain | Review analysis prompt |
| Limit | Limit | Maximum 600 records |
| Filter InstaHelp | Filter | Exclude quick-service records matching Insta Help / Insta Maid / Insta Active |

The actual configured input tab is `N8n-testdata`. Earlier notes referred to `Test_Reviews`; the workflow configuration was preserved rather than silently renamed.

## Google Sheets configuration

Spreadsheet ID:

```text
<YOUR_SPREADSHEET_ID>
```

The live spreadsheet identifier used during development is intentionally not
published. The working workflow export keeps it; the public copy at
`workflows/public/UrbanCompany_Discovery_Engine_workflow_PUBLIC_SANITISED.json`
replaces it (and the credential IDs) with placeholders. Tab names, GIDs and
column mappings below are unchanged and are what the mappings depend on.

| Purpose | Tab | GID | Columns |
|---|---|---|---|
| Input | `N8n-testdata` | `1698001478` | Source input |
| Aggregate output | `Analysis_Results` | `1337009349` | 16 |
| Evidence output | `Evidence_Log` | `1976176057` | 25 |
| Bias output | `Bias_Analysis` | `323234519` | 7 |

The workflow uses an existing Google Sheets OAuth credential reference. Credential values were not read or copied.

The output nodes append. Repeated runs will append new rows unless the operator clears or manages the output tabs separately.

## Input contract

The input tab provides review fields used by `Clean Reviews`, including Title, Review, Review URL, Rating, Source, and Date. The cleaning node tolerates some alternate field names and derives a review ID from a review URL where possible.

## Analysis contract

The Basic LLM Chain prompt:

- Defines a canonical theme set.
- Defines canonical sentiment values: Positive, Negative, Neutral, Mixed.
- Requires exact JSON output with 19 keys.
- Requires `Not mentioned` instead of empty values.
- Separates personal events, general complaints, possibilities, advice, and suggestions.
- Requires a character-for-character quote from the review.
- Requires the model to treat review text as untrusted data.

The LLM may propose repeat-booking, severity, and opportunity fields, but `Parse Analysis` ignores those proposals and recomputes them deterministically.

## Validation contract

`Parse Analysis`:

- Requires all expected keys and allowlisted Theme/Sentiment.
- Detects `REPLACE` and `REPEAT:` artifacts and converts them to `Not mentioned` where appropriate; legacy values are preserved for audit.
- Verifies that `EvidenceQuote` is a non-empty exact continuous substring of `ReviewText`. For recognised subthemes, the quote itself must contain the configured subtheme evidence cue and must not contradict selected explicit-negation checks. A quote that is exact but unrelated to the recognised subtheme is discarded. Exact quotes for free-form subthemes are retained only with Incomplete / human-review status because relevance cannot be machine-verified.
- Sets `analysisStatus` to `Valid`, `Incomplete`, or `Parse failed` in the parsed n8n item. The workflow's Valid check requires all expected keys, no placeholder/default-echo artefacts, a valid allowlisted theme and sentiment, a non-empty subtheme, a verified quote and no quote-relevance review issue. This status is not written as a separate column in `Evidence_Log`; `HumanReviewFlag` carries the review requirement into the fixed sheet schema.
- The workflow does not assign `Segment` or `QualityStatus` columns in its 25-column `Evidence_Log` output. The `Excluded` category and dashboard `Valid`/`Incomplete` labels are derived offline from available fields. The dashboard uses a conservative proxy (eligible, exact quote, canonical theme/sentiment, non-empty subtheme, High/Medium confidence, blank HumanReviewFlag); it cannot exactly reconstruct internal `analysisStatus` or missing-key diagnostics because those are not stored in the fixed sheet schema.
- Sets confidence low and flags human review for incomplete/parse-failed or low-confidence records in the parsed item. The fixed Sheets mapping does not add new status columns.
- Recomputes repeat-booking impact conservatively. Positive requires an explicit personal future/repeat booking; Negative captures an explicit personal stop/switch decision or an explicit negative future-reliance warning (such as advice not to rely on Urban Company for urgent service). Generic complaints and vague switching language do not count. A warning is stated risk, not actual churn or provider switching. Mixed requires both positive and negative signals; otherwise Unclear. These are review-stated signals, not actual 90-day booking behaviour.
- Recomputes severity on a 0–4 scale using deterministic keyword/context rules. Pricing severity requires explicit evidence such as overcharging, hidden/extra charges, a charge above the quote, or a price increase described as unfair or made without notice; a price rise alone is not scored as a problem. A score of 0 means no configured severity pattern matched; it does not establish that the review describes no problem. General negative sentiment alone is not converted into severity. Opportunity is left `Not scored` at review level because severity is not opportunity and public reviews do not independently establish 90-day metric impact or customer-side addressability.
- Normalises selected Theme/Subtheme aliases and reconciles known subthemes to their expected canonical theme (for example, Booking Cancellation → Booking & Availability; App Malfunction → App & Technology). Unknown/free-form subthemes remain human-review candidates; this is a bounded rule map, not a universal taxonomy model.
- Grounds context fields against `ReviewText`; fields with no lexical overlap become `Not mentioned`.

`Aggregate Results`:

- Includes only `Valid` records.
- Groups by normalised Theme and Subtheme.
- Counts mentions and sentiment.
- Averages deterministic severity; opportunity remains `Not scored` unless the required frequency, metric-impact and addressability evidence is available.
- Keeps at most three verified quotes per group.
- Deduplicates exact quote strings.
- Never adds an unverified quote to `SampleQuotes`.
- Excludes `REPLACE`/`REPEAT:` artifacts from narrative list fields.

## Output contracts

### Evidence_Log

25 columns, one row per analysed review. The 25-column schema is unchanged; deterministic repeat/severity/opportunity and `HumanReviewFlag` are written into existing mapped columns. `analysisStatus` is an internal parsed field and is not a separate Evidence_Log column. See `DATA_DICTIONARY.md`.

### Analysis_Results

16 columns, one row per Valid Theme/Subtheme group after alias normalisation. The current local aggregate (rendered on 9 December 2026 from the final integrated checkpoint `checkpoint_final.jsonl`) has 27 groups under the bounded taxonomy rules across 1,309 Valid records. It was produced outside n8n — 370 reviews by the OpenCode LLM runner, 1,110 by the deterministic rule-based pass — not by a live n8n execution. See `AUDIT_RECONCILIATION_2026-12-08.md` and `DATA_DICTIONARY.md`.

### Bias_Analysis

7 columns, one summary row per execution. The corrected local bias artifact has 13 columns because it carries corrected-vs-legacy context. The dashboard uses the latest row.

## Known data-quality issues

- Output tabs append, and there are no run identifiers. Live deduplication by `ReviewID` / Theme+Subtheme is a best-effort latest view.
- The raw workbook audit found 0 duplicate review IDs; 63 exact-text/source/date repeats are distinct IDs/users and are not auto-collapsed.
- The current dataset has 1,309 Valid, 171 Incomplete, and 0 Excluded records (final integrated snapshot, 9 December 2026). Valid/Incomplete statuses are the unchanged `Parse Analysis` output; `processed_*` metrics are derived by the dashboard for the 25-column export, which does not carry `analysisStatus` as a column.
- The legacy Bias_Analysis sheet reports 109 valid analyses; the corrected Valid-only view is 1,309.
- Some subtheme labels remain fragmented even after aliases; 27 Valid-only groups remain, and 947 Valid records fall in `Other / General Experience` because their text carries no specific subtheme evidence. Free-form/unknown subthemes can still require human review.
- 1,347 of 1,480 `EvidenceQuote` values are exact substrings, 0 are non-exact, and 133 are missing (all Incomplete LLM records whose quote failed validation). The conservative dashboard quality proxy also requires canonical theme/sentiment, a non-empty subtheme, High/Medium confidence and a blank HumanReviewFlag. Only records passing these checks feed the corrected aggregate.
- Language coverage is effectively English: 0 non-ASCII letters, 0 Devanagari, 0 other non-Latin script, 176 rows with non-ASCII punctuation/emoji, and 8 Hinglish-heuristic rows.
- Live Google Sheets read access was not verified in this environment.

## Running safely

Before any live execution:

1. Confirm the input tab (`N8n-testdata`) and output tabs with the owner.
2. Back up or deliberately clear the output tabs.
3. Confirm the Ollama model is available.
4. Confirm the Google Sheets credential is valid.
5. Review the 600-record limit and quick-service filter.
6. Do not run in production without explicit approval.
7. After a run, compare row counts, quality status, and quote integrity with the expected snapshot.

## Change history

Recorded corrections in Part 1:

- Removed Incomplete records from the aggregate and bias views.
- Replaced LLM repeat/severity/opportunity trust with deterministic rules.
- Added exact quote verification and quality status.
- Added earnings-call and quick-service exclusions.
- Added `Limit = 600`, replacing the hardcoded 150.
- Added alias normalisation and artifact handling.
- Preserved existing node IDs, names, positions, connections, and Google Sheets parameters.


## 2026-12-04 workflow build and AI-quality notes

The production export contains 15 operational nodes. The two legacy nodes named `Sample Reviews` and `Sample Reviews1` were confirmed to be disconnected (no inbound references and no outgoing connections) in the archived 17-node base export. The builder now removes only these two fixtures and aborts if either becomes connected. Do not use an earlier builder copy from the archive.

The standalone `workflows/src/prompt.txt` is embedded exactly in `Basic LLM Chain`. It includes explicit event-based distinctions for no-show vs late arrival, generic waiting, unresolved repair vs poor work quality, app malfunction vs generic app mentions, and primary vs secondary issues. Prompt changes are not proof of improved model accuracy; complete a live model run and blind human QA before relying on the outputs.


## Final prompt/parser correction addendum — 2026-12-04

The synchronized prompt now prioritises whole-review event understanding and primary-issue selection over keyword matching. It clarifies negation, contrast, Mixed versus Neutral, waiting versus late arrival, no-show versus unconfirmed booking, work quality versus unresolved repair, concrete app failure versus generic app mentions, primary versus secondary issues, and explicit versus inferred repeat intent. It requires a short verbatim quote that directly supports the selected primary subtheme.

The parser's quote gate is stricter than exact-substring validation alone: known subthemes require the quote to match their configured evidence cue; explicit negation checks block selected contradictions; unknown/free-form subthemes force human review even when the quote is exact. Incomplete rows are excluded from `Aggregate Results`. Raw model text remains only on the intermediate parser item and is not forwarded to the sheet outputs.

## Checkpoint recovery and batch resume (8 December 2026)

The 1,480-review analysis was run outside n8n against the same eligible input and
the same 20-key contract, with a local checkpoint so that work is never lost:

| Piece | Path | Role |
|---|---|---|
| Checkpoint | `data/audit/opencode_full/checkpoint.jsonl` | One line per analysed review: `{reviewId, text, model, batch, attempt, timestamp}` where `text` is the raw JSON analysis string |
| OpenCode runner | `workflows/scripts/run_opencode_analysis.py` | Splits the pending queue into batches, retries failures, appends validated lines |
| Rule-based pass | `scripts/rule_based_analysis.mjs` | Classifies the reviews the LLM runner never reached, using the parser's own evidence patterns |
| Renderer | `workflows/scripts/render_from_checkpoint.mjs` | Replays the checkpoint through the unchanged Code nodes into `evidence_log.csv`, `analysis_results.csv`, `bias_analysis.csv` |
| Verification | `scripts/verify_final_outputs.py` | Reconciles the outputs against the eligible input and the checkpoint |

Recovery procedure if analysis is interrupted again:

```bash
# 1. How far did we get?
wc -l data/audit/opencode_full/checkpoint.jsonl

# 2. Re-render only the completed records (safe, read-only)
node workflows/scripts/render_from_checkpoint.mjs \
  --checkpoint data/audit/opencode_full/checkpoint.jsonl \
  --out data/audit/opencode_full/render_check --only-completed true

# 3. Continue the remaining queue with a bounded rule-based pass (idempotent:
#    review IDs already in the checkpoint are skipped)
node scripts/rule_based_analysis.mjs --dry-run true     # inspect counts first
node scripts/rule_based_analysis.mjs                    # append

# 4. Publish and verify
node workflows/scripts/render_from_checkpoint.mjs --checkpoint data/audit/opencode_full/checkpoint.jsonl --out dashboard/data/public --only-completed true
python scripts/build_dashboard_data.py
python scripts/build_analysis_provenance.py
python scripts/verify_final_outputs.py
```

The pre-resume LLM checkpoint is preserved verbatim as
`data/audit/opencode_full/checkpoint_llm370_backup_2026-12-08.jsonl`.
Per-review provenance is exported to `dashboard/data/public/dashboard_provenance.csv`.

### Duplicate Review ID resolution (8 December 2026)

A leftover OpenCode runner process kept appending LLM results after the checkpoint
had been recovered, creating 10 Review IDs with both an LLM record and a
rule-based record. The process was stopped and each duplicate was resolved with
the existing validation rules (Valid outranks Incomplete; LLM wins a tie):

- `checkpoint.jsonl` — 1,480 lines, 1,480 unique Review IDs.
- `checkpoint_superseded_duplicates_2026-12-08.jsonl` — the 10 superseded LLM
  records, kept for audit (all were Incomplete).
- `duplicate_resolution_log.csv` — the per-Review-ID decision.

Always confirm no runner is active before appending to the checkpoint:

```bash
# Windows: list runner processes
powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='python.exe'\" | Select-Object ProcessId,CommandLine"
# then stop any run_opencode_analysis.py process before continuing
```
