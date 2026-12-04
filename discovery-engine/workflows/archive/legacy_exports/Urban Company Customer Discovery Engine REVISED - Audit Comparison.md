# Audit-to-Implementation Comparison

> Current version: v2. v1 history is preserved; v2 targeted corrections are documented at the end.

Static comparison of the verified audit findings against the revised workflow JSON. No runtime test was performed.

| Audit Finding | Implementation in Revised Workflow | Status | Residual Risk |
|---|---|---|---|
| `Filter InstaHelp` was case-sensitive and only checked `instahelp`. | `caseSensitive` is now `false`; checks `instahelp`, `insta help`, and `insta-help` with `notContains`. | Fixed | A genuine non-InstaHelp review that mentions InstaHelp in comparison context will still be excluded. Boundary must be documented. |
| `Clean Reviews` converted missing ratings to `0`. | Missing rating now remains `""`; non-numeric rating text is preserved as text. | Fixed | Downstream consumers must accept blank ratings. Existing output columns are unchanged. |
| `Clean Reviews` silently dropped blank reviews and could return zero records. | Blank rows are still dropped individually, but if input exists and every row is dropped, the node throws a clear error. Raw source fields are retained. | Fixed | Individual corrupt rows are still skipped rather than failing the whole batch. |
| `Clean Reviews` ID precedence was URL-first. | ID precedence is now `existingId -> reviewUrl -> hash`, consistently. | Fixed | Legacy records whose only stable ID was in the URL still resolve through the URL fallback. |
| `Parse Analysis` paired LLM output with `$("Filter InstaHelp").all()` instead of the limited batch. | Now uses `$("Limit").all()`. | Fixed | Assumes the current connection order remains unchanged. Connections were verified unchanged. |
| Quotes were not checked against source review text. | Added whitespace-normalised verbatim check. Non-verbatim quotes are preserved, flagged, and marked `Incomplete`. | Fixed | Paraphrases are flagged for human review rather than automatically rewritten. |
| `REPLACE` placeholders and default-value echoes could pass validation. | Added `REPLACE` detection and a full default-output echo check. | Fixed | Only the exact defined default set is detected; other plausible hallucinations still require human review. |
| Theme and sentiment values could vary by case/whitespace. | Recognised canonical values are normalised by trimmed, case-insensitive matching; display is preserved for unknown values. | Fixed | Unknown values are not force-mapped and may still fragment aggregation. |
| `Aggregate Results` grouped on raw `theme | subtheme`. | Grouping key now normalises whitespace and case while preserving first-seen display values. | Fixed | Similar but genuinely different wordings are not semantically merged. |
| Return signals were merged without labels. | Return behaviour, return reason, and non-return signal are now prefixed and labelled separately. | Fixed | Text values may still overlap semantically. |
| Aggregated quotes were not verified. | `SampleQuotes` accepts only quotes that pass the whitespace-normalised verbatim check. | Fixed | Up to three verified quotes per group are retained. |
| `Evidence Log` recomputed `HumanReviewFlag` and ignored `Parse Analysis`. | Now uses `j.humanReviewFlag` directly. | Fixed | Old records without the flag will log a blank flag. |
| `Evidence Log` review ID precedence was URL-first. | Now `reviewId -> reviewUrl`, matching `Clean Reviews`. | Fixed | Uses the existing 25-column schema unchanged. |
| `Bias Analysis` excluded `Incomplete` records while `Aggregate Results` included them. | Both now include `Valid` and `Incomplete`; `Parse failed` remains excluded. | Fixed | Incomplete records still contribute to sentiment counts and may be lower quality. |
| Bias text had no pipeline counts. | Added counts for received, cleaning drops, duplicate removals, InstaHelp exclusions, and LLM-processed records. | Fixed | Counts are derived from node outputs at runtime; no static figures were invented. |
| 150-record limit truncation was invisible. | Bias text now explicitly states when the filtered set exceeds the limit and by how many records. | Fixed | Truncation is disclosed, not prevented. |
| Cross-run duplicates could still be appended. | Deliberately unchanged. Documented as a limitation. | Not changed | Requires live sheet/schema and workflow-history decisions before safe implementation. |
| Opportunity scoring did not match the desired metric formula. | Deliberately unchanged to preserve existing scoring behaviour. | Not changed | Current score is a prioritisation proxy, not `Frequency x Impact on 90-day repeat-booking metric x Customer-side Addressability`. |
| Ollama context was not configured. | Set `temperature: 0` and `numCtx: 8192`. | Implemented, needs UI verification | Exact support for `numCtx` in the installed n8n Ollama node version must be confirmed in the n8n UI. |
| LLM call had no retry policy. | Added three retries with 2-second waits; continue-on-error remains off. | Fixed | Retries add latency on persistent failures; they do not mask failures. |

## Verification Evidence

- Revised JSON parses successfully as UTF-8 JSON.
- Node count: 17 in both original and revised.
- Node IDs, names, and positions: identical.
- Connections: identical.
- Google Sheets node parameters and credentials: identical.
- All credentials across the workflow: identical by node ID.
- No new JavaScript comments were added.

## v2 Targeted Corrections (Current)

The v1 rows above are preserved as history. The v1 whitespace/case-normalised quote rows are superseded by the v2 rows below.

| Audit Finding | v2 Implementation | Status | Residual Risk |
|---|---|---|---|
| Quote verification lowercased both strings and rewrote whitespace before checking. Altered quotes could pass. | `Parse Analysis` and `Aggregate Results` now perform case-sensitive, contiguous substring verification against the exact `reviewText` field supplied to the LLM. Only `\r\n` to `\n` line-ending normalisation is allowed. No lowercasing, punctuation changes, whitespace collapsing, trimming of the quote, or fuzzy matching. | Fixed | Exact matching may increase `Incomplete` records when the LLM alters even one character. That is intended. Runtime not tested. |
| Empty or missing quote could still produce a `Valid` record with only a human-review flag. | Missing, empty, `Not mentioned`, altered, or non-contiguous quote now adds a validation issue, produces `Incomplete`, and sets a non-empty `humanReviewFlag`. The original quote value is retained. | Fixed | Runtime not tested. |
| Unrecognised theme values were passed through as non-empty text. | Theme must match the confirmed allowlist after case/whitespace normalisation. Unknown values are preserved in the existing `theme` field, marked `Incomplete`, and flagged for review. No fallback to `Other`. | Fixed | Invalid themes remain visible and may still enter aggregation because existing aggregation includes `Incomplete`; no inclusion rule was changed. |
| Unrecognised sentiment values were passed through as non-empty text. | Sentiment must match the confirmed allowlist after case/whitespace normalisation. Unknown values are preserved in the existing `sentiment` field, marked `Incomplete`, and flagged for review. No fallback to `Neutral`. | Fixed | Invalid sentiments may still be counted as neutral/unclear by existing Bias Analysis because it includes `Incomplete`; no inclusion rule was changed. |
| Aggregation independently rechecked quotes with the weaker normalised matcher. | `Aggregate Results` now uses the same strict matcher. Only exact verified quotes can enter `SampleQuotes`. | Fixed | Up to three verified quotes per group are retained, unchanged. |

### v2 Verification Evidence

- v2 JSON parses successfully as UTF-8 JSON.
- Node count: 17. Connection groups: 12.
- Node IDs, names, positions, metadata, and connections are identical to v1 and the original.
- Only `Parse Analysis` and `Aggregate Results` differ from v1.
- `Analysis_Results` remains 16 columns; `Evidence-Log` remains 25 columns; `Bias_Analysis` remains 7 columns.
- All Google Sheets parameters and credentials are identical to v1 and the original.
- All five Code node scripts pass a Node.js syntax parse without execution.
- No workflow execution or external API call was performed.
