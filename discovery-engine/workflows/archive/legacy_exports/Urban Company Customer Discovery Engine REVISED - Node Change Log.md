# Revised Workflow - Node-by-Node Change Log

> Current version: v2. v1 history is preserved; v2 targeted corrections are documented at the end.

## Files

- Source (unchanged): `discovery-engine\workflows\Urban Company Customer Discovery Engine FINAL(Dec 1 at 20_19_33) (1).json`
- Revised copy: `discovery-engine\workflows\Urban Company Customer Discovery Engine REVISED.json`
- Source SHA-256: `892E9772CE941DBF1A47D1B2736B1B162518B020D2DF0F32CD0D8A2610ECF923`
- Revised SHA-256: `F07D04DF3C5830C98AF068EEC8368B915CB874ED7DFF3ABC1D8BB491724BCA8F`

## Invariants Preserved

- Workflow name, workflow ID, and `versionCounter` unchanged.
- Node count unchanged: 17.
- Connection groups unchanged: 12.
- All node IDs unchanged.
- All node names unchanged, including the original manual-trigger name.
- All node positions unchanged.
- All credentials unchanged.
- All Google Sheets node parameters unchanged, including document ID, cached sheet URLs, sheet names, columns, and append operations.
- No node was added, removed, renamed, or reconnected.
- No new JavaScript comments were added to Code nodes.

## Changed Nodes

| Node | Node ID | Change |
|---|---|---|
| `Clean Reviews` | `d0e05df5-766c-4838-9fb8-e7694af817ed` | Missing `Rating` is now preserved as `""` instead of becoming `0`. Raw source fields are retained for audit. A batch where input exists but every row is dropped now throws an explicit error instead of silently returning zero records. Review ID precedence remains `existingId -> reviewUrl -> hash`. |
| `Filter InstaHelp` | `2a7d42ff-55d0-48d5-a393-2d4d8dddab19` | `caseSensitive` changed from `true` to `false`. Added `notContains` checks for `insta help` and `insta-help` while retaining the original `instahelp` check. Condition combinator remains `and`. Original condition ID is preserved; new condition IDs are `c7fce7f5-5a98-4a61-a324-bf27e5394ae5` and `a6bbb7cc-cb39-4dfd-8305-605230f2c9de`. |
| `Basic LLM Chain` | `cc5df01c-d657-4b39-a562-adc40aa9b558` | Added `retryOnFail: true`, `maxTries: 3`, and `waitBetweenTries: 2000`. `onError` remains unset; continue-on-error was not enabled. |
| `Ollama Chat Model` | `190084ef-7745-400b-8e6b-902e7f8cb8a1` | Set `options.temperature: 0` and `options.numCtx: 8192`. Model remains `qwen2.5:3b`. |
| `Parse Analysis` | `904b4119-d05f-48a8-b549-d8bc97c5a1c9` | Upstream pairing changed from `$("Filter InstaHelp").all()` to `$("Limit").all()`. Added whitespace-normalised verbatim quote verification. Added `REPLACE` placeholder detection and suspicious default-value echo detection. Added case/whitespace normalisation for recognised themes and sentiments. Non-verbatim quotes are preserved, flagged, and marked `Incomplete`. Human-review flag is now generated consistently for parse failures, incomplete records, low confidence, missing quote, or missing theme. `analysisStatus`, `parseError`, and `humanReviewFlag` continue to be emitted. |
| `Aggregate Results` | `9e2548a7-4221-4ba8-a474-abe814986e58` | Grouping now normalises theme/subtheme whitespace and case for merging while preserving display text. Merge keys still use theme plus subtheme. Return behaviour, return reason, and non-return signal are now labelled separately. `SampleQuotes` only accepts quotes verified verbatim against the source review text. Output is sorted by `Mentions` descending, then theme and subtheme. `ThemePriorityScore` formula is unchanged. |
| `Evidence Log` | `128e7489-957f-4d8c-95b1-eef7fb26459b` | `HumanReviewFlag` now uses the existing `j.humanReviewFlag` from `Parse Analysis` instead of recomputing it. Review ID precedence changed to `reviewId -> reviewUrl`, matching `Clean Reviews`. All 25 output columns are preserved. |
| `Bias Analysis` | `580c328d-9d40-434d-9f6f-fff34c66b980` | Inclusion now matches `Aggregate Results`: `Valid` and `Incomplete` records are counted; `Parse failed` records are excluded. Added disclosed counts from upstream nodes for received records, cleaning drops, duplicate removals, InstaHelp exclusions, and LLM-processed records. Added an explicit note when the 150-record limit truncates the filtered set. Existing output keys are preserved. |

## Unchanged Nodes

- `When clicking \`Execute workflow'` manual trigger
- `Get row(s) in sheet`
- `Remove Duplicates`
- `Limit`
- `Analysis_Results`
- `Evidence-Log`
- `Bias_Analysis`
- `Sample Reviews`
- `Sample Reviews1`

## Deliberately Unchanged Behaviour

- `Remove Duplicates` still only removes duplicates within a single run. Cross-run deduplication remains a documented limitation because changing it safely requires live sheet/schema decisions.
- `ThemePriorityScore` remains `Mentions x AverageOpportunityScore`. It is a prioritisation proxy, not a validated 90-day repeat-booking impact formula.
- No credentials, authentication, model endpoint, Google Sheets document, tab, column order, or mapping was changed.
- No workflow execution, LLM/API call, n8n import, commit, push, or deployment was performed.

## v2 Targeted Corrections (Current)

The v1 history above is preserved. v2 supersedes the v1 quote-normalisation behaviour and the v1 pass-through behaviour for unknown theme and sentiment values.

### v2 Files and Hashes

- Original backup (unchanged): `Urban Company Customer Discovery Engine FINAL(Dec 1 at 20_19_33) (1).json`
- Revised v1 (unchanged): `Urban Company Customer Discovery Engine REVISED.json`
- Revised v2: `Urban Company Customer Discovery Engine REVISED v2.json`
- Original SHA-256: `892E9772CE941DBF1A47D1B2736B1B162518B020D2DF0F32CD0D8A2610ECF923`
- v1 SHA-256: `F07D04DF3C5830C98AF068EEC8368B915CB874ED7DFF3ABC1D8BB491724BCA8F`
- v2 SHA-256: `D5D95638181278D9D439D2968883814026EA31F789EC749997154CA68B05DE54`

### Confirmed Data Flow

- `Clean Reviews` creates the cleaned `reviewText` field from `Title` and `Review`, then emits it.
- `Limit` only sets `maxItems: 150` and does not transform fields.
- `Basic LLM Chain` receives the item from `Limit` and its prompt uses `Review Text: {{ $json.reviewText }}`.
- `Parse Analysis` reads `$("Limit").all()[index].json.reviewText` and emits `reviewText` from that same source item.
- Therefore strict quote verification compares the LLM quote against the exact `reviewText` field supplied to the LLM, not a separate `Review` or `sourceReview` field.

### v2 Changed Nodes

| Node | Node ID | v2 Change |
|---|---|---|
| `Parse Analysis` | `904b4119-d05f-48a8-b549-d8bc97c5a1c9` | Quote verification is now strict and case-sensitive. It uses `reviewText` from `$("Limit").all()[index].json.reviewText`, the same field supplied to the LLM prompt. Only CRLF-to-LF line-ending normalisation is allowed. Missing, empty, altered, or non-contiguous quotes produce `Incomplete` and a non-empty `humanReviewFlag`; the original quote is retained. Theme and sentiment now use strict allowlists. Valid case variations are normalised to canonical values. Values outside the allowlist are preserved in the existing output fields and produce `Incomplete` plus human review. Validation issues accumulate so one successful check cannot overwrite another failure. |
| `Aggregate Results` | `9e2548a7-4221-4ba8-a474-abe814986e58` | The verified-quote gate now uses the same strict, case-sensitive substring check with only CRLF-to-LF line-ending normalisation. Unverified quotes are excluded from `SampleQuotes`. No grouping, scoring, sorting, or inclusion behaviour changed. |

No other node changed in v2. The only changed nodes versus v1 are `Parse Analysis` and `Aggregate Results`.

### v2 Preserved Behaviour

- 17 nodes, 17 node IDs, 17 node names, 17 positions, and 12 connection groups.
- Workflow topology, metadata, credentials, Google Sheets document IDs, tabs, headers, column order, mappings, and append settings.
- `Analysis_Results` 16 columns, `Evidence-Log` 25 columns, `Bias_Analysis` 7 columns.
- Opportunity scoring, Ollama model, temperature, context setting, retries, InstaHelp filtering, cleaning, deduplication, aggregation logic, Evidence Log flag preservation, and Bias Analysis counts/truncation disclosure.

### v2 Static Verification

- v2 JSON parses as UTF-8 JSON.
- Node count is 17 and connection-group count is 12.
- Node IDs, names, positions, and connections are identical to v1 and the original.
- Only `Parse Analysis` and `Aggregate Results` differ from v1.
- All five Code node scripts pass a Node.js syntax parse without execution.
- No workflow was executed and no external API was called.
