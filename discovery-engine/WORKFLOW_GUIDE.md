# Workflow Guide

## Corrected Part 1 file

`discovery-engine/workflows/Urban Company Customer Discovery Engine FINAL - PART 1 COMPLETE.json`

| Item | Value |
|---|---|
| SHA-256 | `658C3B730536EBDFAD25FADA0C0A3C1F19D41A9F5F0B5FEF60E094391479E4B4` |
| Size | 100,120 bytes (UTF-8, LF) |
| Nodes | 15 |
| Connection groups | 12 |
| Limit value | 600 |
| Quick-service patterns | 7 |

The workflow was built and node-tested offline. It was not imported, executed, deployed, or modified on a live n8n instance. Existing production node identities, positions, connections, Google Sheet ID, tab mappings, and credential references are preserved. The two disconnected `Sample Reviews` Set nodes were removed because they had no connections and no expression references.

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
1azR57gJ_zqfgTLjOerVBDwvM_DdFanvltB5T-uFpgbM
```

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
- Verifies that `EvidenceQuote` is a non-empty exact continuous substring of `ReviewText`.
- Sets `analysisStatus` to `Valid`, `Incomplete`, or `Parse failed` in the parsed n8n item. The workflow's Valid check requires all expected keys, no placeholder/default-echo artefacts, a valid allowlisted theme and sentiment, a non-empty subtheme, and an exact quote. This status is not written as a separate column in `Evidence_Log`.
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

16 columns, one row per Valid Theme/Subtheme group after alias normalisation. The corrected local aggregate rebuilt from the legacy 110-row snapshot has 9 groups under the revised bounded taxonomy rules. It is not a fresh run of the corrected final workflow. See `DATA_DICTIONARY.md`.

### Bias_Analysis

7 columns, one summary row per execution. The corrected local bias artifact has 13 columns because it carries corrected-vs-legacy context. The dashboard uses the latest row.

## Known data-quality issues

- Output tabs append, and there are no run identifiers. Live deduplication by `ReviewID` / Theme+Subtheme is a best-effort latest view.
- The raw workbook audit found 0 duplicate review IDs; 63 exact-text/source/date repeats are distinct IDs/users and are not auto-collapsed.
- The legacy processed snapshot has 38 Valid, 58 Incomplete, and 14 Excluded records. These statuses were assigned by offline enrichment and are not present as columns in the n8n Evidence_Log output.
- The legacy Bias_Analysis sheet reports 109 valid analyses; the corrected Valid-only view is 38.
- Some subtheme labels remain fragmented even after aliases; 9 Valid-only groups remain in the rebuilt legacy snapshot; free-form/unknown subthemes can still require human review.
- 65 of 110 `EvidenceQuote` values are exact substrings, 43 are unverified, and 2 are missing. The conservative dashboard quality proxy also requires canonical theme/sentiment, a non-empty subtheme, High/Medium confidence and a blank HumanReviewFlag. Only records passing these checks feed the corrected aggregate.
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
