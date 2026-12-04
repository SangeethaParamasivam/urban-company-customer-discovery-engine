# Placeholder Fix Audit

Audit date: 2026-12-02
Source workflow: `Urban Company Customer Discovery Engine FINAL.json`
Corrected candidate: `Urban Company Customer Discovery Engine FINAL - PLACEHOLDER FIX.json`
Mode: static inspection and isolated JavaScript fixture tests only

No n8n execution, import, activation, LLM call, Google Sheets access, or Google Sheets write was performed.

## Scope

This candidate makes one narrow correction to the current final workflow:

- Exact `REPLACE` placeholders and generated values beginning with `REPEAT:` are treated as processing artifacts.
- Contaminated generated values are replaced with the existing schema-compatible default, `Not mentioned`.
- The analysis record is marked `Incomplete`, and the existing human-review flag is set.
- Contaminated values are excluded from aggregate list and summary fields.
- Valid adjacent analysis fields are preserved.
- Existing quote verification, exact quote deduplication, and the three-quote limit are retained.

No Google Sheets schema, tab, mapping, connection, node identity, position, or credential reference was changed.

## File hashes

| File | SHA-256 |
|---|---|
| Original backup | `892E9772CE941DBF1A47D1B2736B1B162518B020D2DF0F32CD0D8A2610ECF923` |
| Current final workflow | `49C891CDE9E8876EB44CA70AC19F2607026CB2F16FB894A595DADA7E7A14B0C0` |
| Corrected candidate | `CB13B503818B75AB7494EE58083436B5EFA5D5BDABBE6EC51B7841A100D43B1F` |

The original backup and current final workflow hashes match the pre-change values. Neither file was modified.

## Structural preservation

| Check | Result |
|---|---|
| JSON parses | Pass |
| Node count | 17 in both final and candidate |
| Connection source groups | 12 in both |
| Directed connection edges | 14 in both |
| Node IDs | Unchanged |
| Node names | Unchanged |
| Node types | Unchanged |
| Node positions | Unchanged |
| Connections and topology | Unchanged |
| Workflow settings and metadata values | Unchanged |
| Google Sheets document ID | Unchanged |
| Sheet/tab names | Unchanged |
| Header names and order | Unchanged |
| Sheet field mappings and expressions | Unchanged |
| Append/update settings | Unchanged |
| Credential references | Unchanged |
| Active flag | `false` in both |
| Sample nodes | Disconnected in both |

The only value differences between final and candidate are the `jsCode` parameters of:

- `Parse Analysis`
- `Aggregate Results`

## Existing sheet contract

The workflow uses the existing spreadsheet ID and these existing tabs:

| Purpose | Tab | Columns |
|---|---|---:|
| Aggregate output | `Analysis_Results` | 16 |
| Evidence output | `Evidence_Log` | 25 |
| Bias output | `Bias_Analysis` | 7 |
| Input | `N8n-testdata` | Existing source schema |

The node named `Evidence-Log` writes to the existing tab named `Evidence_Log`. The hyphenated node name and underscored tab name were preserved.

## Code changes

### Parse Analysis

Added:

```js
const isPlaceholder = (v) => /^\s*REPLACE\s*$/i.test(String(v ?? ""));
const isRepeatArtifact = (v) => /^\s*REPEAT:/i.test(String(v ?? ""));
const isArtifact = (v) => isPlaceholder(v) || isRepeatArtifact(v);
```

Changed generated text normalization so artifacts use the existing default:

```js
const textValue = (v) => isArtifact(v)
  ? "Not mentioned"
  : (v === undefined || v === null || String(v).trim() === "" ? "Not mentioned" : v);
```

Changed theme and sentiment normalization so artifacts are invalid rather than passed into grouping.

Changed validation reporting from exact placeholders only to all detected artifacts:

```js
const artifacts = result ? expectedKeys.filter((key) => isArtifact(result[key])) : [];
if (artifacts.length) validationIssues.push("Placeholder or processing artifact values: " + artifacts.join(", "));
```

The raw LLM response is retained in `rawLLMResponse` for audit. It is not written to Google Sheets.

### Aggregate Results

Added the same artifact predicate and artifact exclusion in:

- `addUnique()`
- `addLabeledUnique()` for return signals
- `addExactUnique()` for exact quote strings
- Theme and subtheme guards

These exclusions apply only to exact `REPLACE` and leading `REPEAT:` values. Other values follow the existing logic.

### Quote behaviour retained

- Case-sensitive contiguous substring verification retained.
- Only `\r\n` to `\n` line-ending normalization retained.
- No fuzzy matching added.
- Paraphrases are not accepted as verified quotes.
- Valid quotes are not trimmed or rewritten.
- Duplicate exact quote strings are removed.
- `SampleQuotes` remains limited to three verified quotes.
- `REPLACE` and `REPEAT:` values are not added to `SampleQuotes`.

## Static JavaScript checks

All five Code nodes passed `node --check` with Node.js `v24.21.0`:

| Code node | Result |
|---|---|
| `Clean Reviews` | PASS |
| `Parse Analysis` | PASS |
| `Aggregate Results` | PASS |
| `Evidence Log` | PASS |
| `Bias Analysis` | PASS |

## Isolated fixture tests

These tests executed the extracted Code-node JavaScript with temporary in-memory fixtures. They did not use research data or connect to n8n.

| # | Test | Result |
|---:|---|---|
| 1 | Valid generated field | PASS |
| 2 | Exact `REPLACE` placeholder | PASS |
| 3 | `REPLACE` with leading/trailing whitespace | PASS |
| 4 | Value beginning with `REPEAT:` | PASS |
| 5 | Value with leading whitespace before `REPEAT:` | PASS |
| 6 | Valid field alongside a contaminated field | PASS |
| 7 | Valid exact quote | PASS |
| 8 | Paraphrased/non-verbatim quote | PASS |
| 9 | Duplicate exact quotes | PASS |
| 10 | More than three valid quotes | PASS |
| 11 | Aggregate artifact exclusion | PASS |
| 12 | CRLF quote normalization | PASS |

Observed behavior:

- Exact `REPLACE` and leading `REPEAT:` values are emitted as `Not mentioned` for generated text fields.
- Contaminated records receive `analysisStatus = Incomplete` and a non-empty `humanReviewFlag`.
- Unaffected fields and source metadata are preserved.
- Paraphrased quotes remain available in `rawLLMResponse` and the quoted output field for audit, but are marked `Incomplete` and excluded from aggregate `SampleQuotes`.
- Aggregate list fields do not receive `REPLACE` or `REPEAT:` values.
- Valid aggregate fields remain present.
- Duplicate exact quotes are removed.
- Four valid unique quotes produce at most three `SampleQuotes`.

## Limitations

- This audit is static and fixture-based.
- The corrected candidate has not been imported into n8n.
- The workflow has not been executed.
- No LLM call was made.
- No real Google Sheets read or write was performed.
- Runtime behavior in a specific n8n version remains unverified.
- The local CSV snapshot is not modified by this candidate.

## Recommendation

Keep `Urban Company Customer Discovery Engine FINAL - PLACEHOLDER FIX.json` as a review candidate. Do not replace the current final workflow or execute the candidate until the owner approves import and test execution.
