# Model accuracy validation protocol — Urban Company Discovery Engine

## What this protocol can establish

A comparison can show whether `qwen2.5:3b` produces more classification errors than a second model on the same review set and prompt. It cannot prove that every disagreement is the model's fault: some reviews are ambiguous, and the reference labels may themselves be wrong. Human-adjudicated labels are the reference standard.

## Before comparing models

1. Select a fixed sample of 50–100 genuine reviews, preserving their original IDs and text. Include positive, negative, mixed, neutral/unclear, multiple service categories, and short/long reviews where available.
2. Have a human reviewer label each review **before seeing either model's output**. Record primary theme, subtheme, sentiment, and one exact evidence quote. For uncertain cases, record `Ambiguous` and the reason rather than forcing a label.
3. Have a second reviewer independently label the same sample if possible. Resolve disagreements together and preserve the original independent labels. Do not treat assistant-authored draft labels as gold labels until humans adjudicate them.
4. Freeze one prompt version, taxonomy, JSON schema, and validation rules. Use the same review text and prompt for both models. Change only the model.
5. Save raw model responses separately from parsed workflow output, along with model name/version, prompt version, run date, temperature, and any errors. Do not overwrite the source reviews.

## Run the comparison

1. Run the fixed sample through `qwen2.5:3b` with temperature 0 and save its raw JSON responses.
2. Run the exact same sample and prompt through a second capable model. Keep settings as comparable as possible and save raw responses.
3. Run both raw outputs through the same parser/validation code, or compare raw outputs first and parsed outputs second. This isolates model generation from parser effects.
4. Repeat the Ollama run once on a smaller subset (for example 20 reviews) to check whether the same input produces materially different answers across runs.
5. Manually inspect every mismatch and classify it as one of: model misunderstanding, ambiguous/defective prompt or taxonomy, reference-label disagreement, malformed JSON/formatting, parser/normalisation issue, unsupported evidence, or item-linking issue.

## Report these measures separately

- Theme exact-match accuracy.
- Subtheme exact-match accuracy (after a documented alias-normalisation rule).
- Sentiment exact-match accuracy.
- Evidence quote exact-substring rate and quote relevance rate (these are different checks).
- JSON/schema success rate.
- Unsupported-claim rate from human review of all analytic fields.
- Repeat-run consistency for Ollama.
- Pairing integrity: count of `Verified`, `Pairing error`, `Incomplete`, and `Parse failed` records. Any missing/ambiguous link must be quarantined, not silently matched by row position.
- Results by review length, sentiment class, service category and language where sample size permits.

Always show numerator and denominator (for example, 34/50), not only percentages. Do not combine these dimensions into one accuracy score: a model can classify the theme correctly while inventing an evidence quote.

## How to attribute the error

| Evidence | Interpretation |
|---|---|
| Raw Ollama JSON already contains the wrong theme/subtheme/sentiment or an invented claim | Model output error, potentially influenced by prompt/taxonomy ambiguity |
| Raw JSON is correct but parser output changes or blanks a supported value incorrectly | Parser/normalisation bug |
| Raw JSON is invalid or omits required keys | Model formatting/schema-following failure |
| Quote is not an exact substring of the source review | Model evidence-selection error; parser should reject it |
| Quote is exact but unrelated to the assigned issue | Model relevance error; semantic validation/human review should catch it |
| Response is attached to the wrong review | Workflow item-linking error, not a classification-accuracy error |
| Both models and human reviewers disagree on the same ambiguous review | Reference/taxonomy ambiguity; adjudicate or mark ambiguous |
| Ollama changes its answer on repeat runs with identical inputs/settings | Model output instability |

## Current evidence in this package

The existing 50-review benchmark is retrospective: it compares historical saved `Evidence_Log` values with assistant-authored draft labels. It is **not** a live Ollama evaluation, and the labels have not been independently adjudicated. Its current comparison is theme 31/50 (62%), subtheme 18/50 (36%), sentiment 47/50 (94%), and exact quote-substring 27/50 (54%); 39/50 cases have at least one measured mismatch. These figures describe the historical stored output versus the draft labels only. They do not establish the accuracy of the current prompt/parser or prove that Ollama alone caused the errors.

No live Ollama inference was available during this package's offline verification. A live n8n test is also required to verify `pairedItem` propagation through the installed Basic LLM Chain version before running a large batch.
