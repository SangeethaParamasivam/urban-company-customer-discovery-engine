# Limitations, Manual Configuration, and Schema Confirmation

> Current version: v2. v1 history is preserved; v2 targeted corrections are documented at the end.

## Google Sheets Schema Preservation

Static validation confirms that every Google Sheets node has byte-equivalent parameters and credentials before and after the revision. No sheet document ID, tab, cached URL, column mapping, header order, operation, or credential was changed in the workflow.

| Node | Sheet | GID | Operation | Status |
|---|---|---|---|---|
| `Get row(s) in sheet` | `N8n-testdata` | `1698001478` | Read | Unchanged |
| `Analysis_Results` | `Analysis_Results` | `1337009349` | Append | Unchanged |
| `Evidence-Log` | `Evidence_Log` | `1976176057` | Append | Unchanged |
| `Bias_Analysis` | `Bias_Analysis` | `323234519` | Append | Unchanged |

Important: the workflow JSON preserves the existing column mappings, but n8n must still be able to match those mappings to the actual Google Sheet headers. After import, open each Sheets node and visually confirm header names, column order, and the target tab before running. Do not let n8n auto-remap or rewrite the sheet schema.

`Evidence Log` continues to emit the same 25 output fields, in the same order:

`ReviewID`, `ReviewText`, `Source`, `Date`, `ReviewURL`, `Rating`, `Theme`, `Subtheme`, `Sentiment`, `CustomerNeed`, `Expectation`, `Trigger`, `PainPoint`, `Experience`, `RepeatBookingImpact`, `RepeatBookingReason`, `NonReturnSignal`, `ReturnBehaviour`, `Alternative`, `UnmetNeed`, `SegmentContext`, `OpportunityScore`, `EvidenceQuote`, `Confidence`, `HumanReviewFlag`.

## Limitations Not Resolved

- The workflow was not executed. All checks are static JSON comparisons. Runtime behaviour is unverified.
- `numCtx: 8192` is written in the Ollama node options, but this task did not confirm that the installed n8n Ollama node version accepts that exact option key. Open the node in the editor and verify it remains visible and effective. If the UI drops it, use the node-supported context option instead.
- `Remove Duplicates` only deduplicates within one execution. Records already appended in a previous run can still be appended again unless the input sheet is cleaned or a persistent cross-run deduplication design is added.
- `ThemePriorityScore` remains `Mentions x AverageOpportunityScore`. It is not the desired `Frequency x Impact on 90-day repeat-booking metric x Customer-side Addressability` formula and should not be presented as validated repeat-booking impact.
- `Bias Analysis` now includes `Valid` and `Incomplete` records and excludes `Parse failed`. Incomplete records are still lower-quality inputs.
- The 150-record limit is disclosed in `Bias Analysis` but not removed. Coverage may still be truncated.
- `InstaHelp` filtering is still keyword-based. A genuine non-InstaHelp review that mentions InstaHelp for comparison will be excluded. The new `insta help` and `insta-help` variants increase coverage but also increase this boundary risk.
- Quote verification is whitespace-normalised and case-insensitive substring matching only. It does not detect semantic paraphrases that happen to share the same words, and it can accept a short generic quote found anywhere in the review.
- Placeholder detection only catches exact `REPLACE` values. Default-echo detection only catches the full predefined default object. Other plausible hallucinations still require review.
- Human-review flags are heuristic. They are not a guarantee that every bad classification is caught.
- Review data is self-selected. It cannot prove actual 90-day repeat booking, and it cannot represent customers who silently did not return.
- No credentials, model endpoint, or Google Sheets access was validated.

## Manual Configuration and Import Checklist

1. Keep the original exported workflow unchanged.
2. Review the revised JSON diff and this documentation.
3. Import `Urban Company Customer Discovery Engine REVISED.json` as a new workflow, or into a non-production n8n workspace. Do not overwrite the original.
4. Confirm the Google Sheets credential still resolves after import.
5. Open all four Google Sheets nodes and visually confirm document, tab, headers, column order, and append mapping.
6. Open `Ollama Chat Model` and confirm `temperature = 0` and that the context option (`numCtx`) is accepted by the installed node version.
7. Confirm the `qwen2.5:3b` model is available.
8. Confirm retry settings on `Basic LLM Chain`: `retryOnFail = true`, `maxTries = 3`, `waitBetweenTries = 2000`, and no continue-on-error.
9. Use a synthetic test sheet or pinned data for the test-case specification.
10. Do not run synthetic test cases against the live `N8n-testdata` sheet or append outputs to production tabs.
11. After validation, compare output columns and sample records against the original workflow behaviour.
12. Activate or deploy only after explicit approval.

## v2 Targeted Corrections (Current)

The v1 limitations above remain as history. The v1 statement that quote verification is whitespace-normalised and case-insensitive is superseded by v2.

### Confirmed Source Text

- `Clean Reviews` produces the cleaned `reviewText` from `Title` and `Review`.
- `Limit` does not change fields; it only applies `maxItems: 150`.
- `Basic LLM Chain` receives the `Limit` item and its prompt includes `Review Text: {{ $json.reviewText }}`.
- `Parse Analysis` reads `$("Limit").all()[index].json.reviewText`, the same field supplied to the LLM.
- Strict quote verification therefore uses the exact LLM input field. No substitute source text is used.

### Confirmed Allowlists

Themes:

`Trust & Safety`, `Booking & Availability`, `Service Experience`, `Pricing & Transparency`, `Professional Quality`, `Customer Support`, `App & Technology`, `Convenience`, `Other`.

Sentiments:

`Positive`, `Negative`, `Neutral`, `Mixed`.

Case and surrounding/collapsed whitespace are normalised only for allowlist matching. Unknown values are not mapped to `Other` or `Neutral`.

### v2 Limitations and Manual Checks

- v2 was not executed. Runtime behaviour is unverified.
- Strict quote matching allows only CRLF-to-LF line-ending normalisation. It does not lowercase, trim, collapse whitespace, change punctuation, or use fuzzy matching. The result may be more `Incomplete` records than v1 by design.
- A quote is verified against the cleaned `reviewText` supplied to the LLM. If upstream cleaning changes, the verification target changes with it.
- Missing/empty quotes now produce `Incomplete` and human review rather than a `Valid` record with only a flag.
- Invalid themes and sentiments are preserved in the existing output fields, marked `Incomplete`, and flagged. No new output column was added.
- Existing `Aggregate Results` still includes `Incomplete` records. As a result, an invalid but preserved theme may still appear in an aggregate group. Changing aggregation inclusion was outside the two requested corrections.
- Existing `Bias Analysis` still includes `Incomplete` records. An invalid preserved sentiment may be counted as neutral/unclear. Changing Bias inclusion was outside the two requested corrections.
- `Analysis_Results` remains 16 columns, `Evidence-Log` remains 25 columns, and `Bias_Analysis` remains 7 columns. No mapping or header changed.
- The installed n8n Ollama node still needs manual confirmation for `numCtx`.
- Cross-run deduplication and the proxy opportunity score remain unresolved.

### v2 Manual Checklist

1. Keep the original and v1 JSON files unchanged.
2. Review `Urban Company Customer Discovery Engine REVISED v2.json` against v1.
3. Import v2 only into a non-production n8n workspace.
4. Confirm all four Google Sheets nodes still resolve the same document, tabs, headers, columns, and append settings.
5. Confirm the Ollama node and model settings, including `numCtx`.
6. Run Q1-Q6, T1-T5, S1-S5, and C1-C2 from the test-case document using synthetic data only.
7. Confirm exact quotes pass and altered quotes fail; confirm unknown theme/sentiment values produce `Incomplete` and non-empty `humanReviewFlag`.
8. Confirm unverified quotes never appear in `SampleQuotes`.
9. Do not run synthetic cases against production tabs.
10. Activate only after explicit approval.
