# Prompt refinement — 6 December 2026

## Scope

This is a targeted clarity refinement to the existing Qwen 2.5 3B prompt. It does not redesign the workflow or change the output contract. The intent is to address failure modes observed in the user's five-review live test while keeping the current evidence-first approach.

## Changes

- Removed duplicated, overlapping sentiment, quote and retention safeguard text; kept one concise set of instructions plus the detailed quote section.
- Shortened the sentiment field instructions while retaining negation, historical-vs-current evaluation, Mixed, Neutral, and ambiguity handling.
- Made exact quote extraction more operational: locate source words first, copy rather than compose, compare word-for-word, and shorten the excerpt rather than paraphrase.
- Clarified that explicit improvement suggestions must be captured in `unmetNeed`, including in otherwise positive reviews, without treating a suggestion as proof the failure occurred.
- Aligned the prompt's severity-3 description for explicit price-increase wording with the existing deterministic parser rule. No severity code was changed in this refinement.
- Made the existing theme taxonomy's allowed values explicit, including Convenience.

## Preserved

- All 20 output JSON keys and their exact order.
- Review ID echo and per-review isolation.
- Existing theme/subtheme taxonomy and disambiguation rules.
- Evidence-only extraction, first-person retention safeguards, opportunity-score null behaviour, and confidence values.
- Parser, Code nodes, node topology, connections, credentials, Google Sheets spreadsheet/tab/header/schema/mappings, workflow settings, and source review data.

## Validation boundary

This is a prompt-only model-quality improvement, not proof of improved inference. Static verification confirms that the source prompt is embedded in the workflow and that protected workflow structures remain unchanged. Offline regression tests validate the parser/pipeline code, not the Ollama model's interpretation. The same five-review live n8n/Ollama test is still required before processing the full 1,480 eligible reviews.
