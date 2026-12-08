# Final completion change log — 2026-12-04

## Baseline selection
- Compared both uploaded ZIPs.
- Selected `UrbanCompany_Customer_Discovery_Engine_PART1_FINAL` as the working baseline because it contains the later 45-test JavaScript regression suite, 15-node production workflow, protected baseline and post-audit corrections.
- Used the Claude ZIP for cross-checking; its workflow still contained 17 nodes, including two disconnected sample fixture nodes.

## AI quality and evidence
- Added a 50-review draft benchmark from existing source reviews (44 Google Play, 6 Apple App Store); no synthetic reviews were added.
- Added reproducible retrospective evaluator, per-case comparison, JSON summary and theme/subtheme/sentiment confusion matrices.
- Recorded stored-snapshot match rates transparently: theme 62%, subtheme 36%, sentiment 94%, exact quote 54%. These are not live-model accuracy figures and labels need independent human adjudication.
- Strengthened prompt distinctions for no-show, late arrival, generic waiting, repair outcomes, app malfunctions, pricing, professional conduct, primary vs secondary issues, multi-issue reviews and Other/Not mentioned.
- Fixed contradictory prompt instructions so only `opportunityScore` may be null.
- Synchronized `workflows/src/prompt.txt` with the prompt embedded in the n8n Basic LLM Chain.

## Workflow and protected structures
- Fixed `build_final_workflow.py` so it removes only `Sample Reviews` and `Sample Reviews1` after verifying both are disconnected. It aborts if either fixture becomes connected.
- Rebuilt the workflow as a 15-node export; no protected node IDs, names, connections, credentials, settings or Google Sheets mappings were changed.
- Preserved the 25 / 16 / 7 output schemas and append configuration.

## Testing
- 38 Python tests passed.
- 45 JavaScript workflow-node tests passed.
- 880/880 Python/JavaScript grounding parity checks passed.
- Python compilation and maintained JavaScript syntax checks passed.
- Workflow builder, JSON validation, prompt synchronization and protected-structure verification passed.

## Explicit limitations
- No live Ollama model inference, n8n execution, Google Sheets read/write or browser-based dashboard QA was possible.
- Full 1,480-eligible-record workflow execution remains outstanding; the workflow cap is 600 per run.
- Neither uploaded ZIP contained the separately referenced 1,695-row raw workbook. Packaged audit metadata reports 1,611 raw rows / 1,480 eligible; the 1,695-row workbook itself could not be verified or hash-compared.


## Final targeted AI-quality correction pass (2026-12-04)

- Established `candidate_pristine/UrbanCompany_Customer_Discovery_Engine` as the sole authoritative extracted project copy; Claude's package was used only for cross-checking.
- Expanded the maintained prompt with a whole-review classification decision order, primary-versus-secondary issue guidance, calibration examples for negation/contrast/mixed/neutral sentiment, quote relevance, and conservative 90-day repeat-intent interpretation.
- Strengthened `Parse Analysis`: exact quotes for recognised subthemes must themselves support the subtheme; explicit-negation contradictions are rejected for selected categories; exact quotes for free-form subthemes are retained only with Incomplete / Low-confidence / human-review status. Invalid or unrelated quotes are replaced with `Not mentioned`.
- Kept raw LLM text on the intermediate parser output for audit only; verified that explicit Evidence Log and aggregate mappings do not forward it. Incomplete records remain excluded from valid aggregates.
- Added 7 JavaScript regression cases and 1 Python benchmark-label preservation test; added `label_adjudication_register.csv` for 10 ambiguous cases plus 3 potentially incorrect reference labels. Original benchmark labels and genuine review data were not changed.
- At the 2026-12-04 checkpoint: 54/54 JavaScript and 40/40 Python tests passed. Superseded by the 2026-12-06 rerun below (88/88 JavaScript; 42/42 Python).


## 2026-12-06 correlation-safety correction

- Removed the unsafe positional fallback from Parse Analysis. Responses are now linked only by unambiguous n8n `pairedItem` metadata and then cross-checked against the echoed review ID.
- Missing, ambiguous, invalid, wrong-input and out-of-range links are quarantined as Incomplete; they cannot enter Evidence Log or valid aggregates.
- Synchronized embedded workflow Code node with `workflows/src/parse_analysis.js`.
- Expanded JavaScript correlation regression coverage. Final offline rerun: 88/88 JavaScript tests, 42/42 Python tests, 880 parity checks with zero mismatches, and protected-structure verification PASS.
- Live n8n link propagation and live Ollama inference remain unverified.
