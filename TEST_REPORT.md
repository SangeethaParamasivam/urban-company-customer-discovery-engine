# Final offline test and quality report

**Verification date:** 2026-12-06  
**Package status:** Offline-tested candidate; live integrations and live LLM inference remain unverified.

## Automated test results

| Check | Result |
|---|---:|
| Python unit/regression tests | **PASS — 42/42** |
| JavaScript workflow-node tests | **PASS — 88/88** |
| Python/JavaScript field-grounding parity | **PASS — 880/880 checks; 0 mismatches** |
| Python compilation (`compileall`) | **PASS** |
| JavaScript syntax (`node --check` on all maintained Code-node files) | **PASS** |
| n8n workflow JSON parse and builder validation | **PASS — 15 operational nodes, 12 connection groups** |
| Prompt source / embedded n8n prompt synchronization | **PASS — exact match** |
| Protected structure verifier | **PASS** |
| 50-case benchmark integrity checks | **PASS — 50 genuine source rows; unique IDs; exact annotation anchors** |
| Offline benchmark evaluation script | **PASS — report and confusion matrices generated** |

The JavaScript suite now includes explicit regression tests proving that missing, empty, paraphrased, altered-grammar, non-contiguous and semantically unrelated quotes are rejected for recognised subthemes; exact relevant continuous quotes are preserved character-for-character; and exact quotes for free-form subthemes are retained only with Incomplete / human-review status. It verifies that raw model responses remain on the intermediate parser item but do not reach Evidence Log or aggregate outputs, and that Incomplete records are excluded from valid aggregates. It also checks that the parser does not override model sentiment labels for negation, understatement, mixed clauses, contrast, sarcasm or neutral factual text. These are parser/prompt regression fixtures, not live AI reasoning tests. The Python suite includes seven benchmark integrity checks, including preservation of the 13-case label-adjudication register and coverage of the 39-case mismatch review register.

## Protected workflow and data checks

- The workflow has **15 operational nodes**. The legacy `Sample Reviews` and `Sample Reviews1` nodes were verified to have no incoming or outgoing connections in the archived base export and were omitted by the corrected builder.
- All remaining node IDs, names, types, positions, credentials, connections and workflow-level settings are preserved against the protected baseline.
- Google Sheets tabs, IDs, column mappings, append behaviour and output schemas are preserved: `Analysis_Results` **16**, `Evidence_Log` **25**, `Bias_Analysis` **7** columns.
- The 110-row `evidence_log.csv` source ReviewID / ReviewText pairs and column order are unchanged. The uploaded ZIPs do not contain the historical 1,695-row workbook; the included historical audit metadata reports 1,611 raw rows / 1,480 eligible. Therefore the 1,695-row workbook itself could not be verified or hash-compared.
- The standalone prompt and embedded `Basic LLM Chain` prompt match exactly. The `Parse Analysis` source and embedded Code node also match exactly. The 50-case benchmark distribution is 46 Negative, 3 Mixed, 1 Positive and 0 Neutral; neutral handling is covered only by an offline parser fixture because no confidently neutral review was identified in the available 110-row snapshot. The separate label-adjudication register records 10 ambiguous labels and three suspected reference-label issues; original benchmark labels remain unchanged. No synthetic review was added to the benchmark.
- The builder now removes only the two disconnected legacy sample fixtures and refuses to remove them if they become connected.

## AI quality evaluation — retrospective, not live inference

A 50-case manually annotated benchmark was created from the existing 110-row review snapshot: **44 Google Play reviews and 6 Apple App Store reviews**. No synthetic reviews were added. Labels and rationales are assistant-authored and require independent human adjudication before they can be treated as a formal gold standard.

The evaluation script compares the benchmark labels with the stored historical `Evidence_Log` classifications. It does not call Ollama and does not run the current prompt through a model.

| Measure | Result |
|---|---:|
| Theme exact match | **31/50 (62%)** |
| Subtheme exact match after existing alias normalisation | **18/50 (36%)** |
| Sentiment exact match | **47/50 (94%)** |
| Stored evidence quote is an exact, case-sensitive substring | **27/50 (54%)** |
| Cases with at least one theme, subtheme, sentiment or quote mismatch | **39/50** |

### Error patterns observed

- **Theme false positives:** some records whose primary subject is service quality, professional conduct or booking cancellation were classified as Customer Support because support was also mentioned.
- **Theme false negatives:** an app booking/contact-flow problem was assigned to Booking & Availability; some incomplete-service/repair problems were routed to Pricing & Transparency when charges were also discussed.
- **Subtheme errors:** specific booking-confirmation, app-flow, availability and work-quality cases were often collapsed into a broader or competing label. This is the weakest measured classification dimension.
- **Sentiment false negatives:** three reviews with meaningful positive and negative clauses were stored as Negative rather than Mixed (for example, good service alongside repeated appointment cancellations, or a good service outcome alongside a material concern).
- **Evidence:** only 27 of 50 stored quote fields were exact source substrings. The current parser has an exact-quote gate and discards unsupported quotes from the EvidenceQuote output (using `Not mentioned`) while marking the record Incomplete; the stored snapshot predates this parser correction and is not a replay of current model output.

The confusion matrices and per-case comparisons are in `data/audit/manual_benchmark_*_confusion.csv` and `data/audit/manual_benchmark_case_results.csv`. The machine-readable summary is `data/audit/manual_benchmark_evaluation.json`.

**Unsupported inference rate:** not calculated. It requires independent field-by-field human adjudication of the full generated analysis; exact-quote and classification checks alone cannot establish this rate.

**Human review:** all 50 assistant-authored labels should be independently adjudicated before formal submission as a gold benchmark. In addition, **39/50** cases have at least one measured mismatch against the saved historical output and should be prioritised for review.

## Live integrations not tested

- No Ollama executable or local Ollama service was available (`127.0.0.1:11434` refused the connection). No live model responses were generated.
- No n8n instance was connected or executed.
- No Google Sheets OAuth credentials or live reads/writes were available.
- The complete 1,480-eligible-record run was not performed. The workflow limit remains 600 items per execution.
- The Streamlit dashboard was not launched in a browser in this environment. Dashboard data-layer tests and reconciliation passed, but visual/browser QA remains outstanding.

## Interpretation

The offline code and workflow checks pass, but the retrospective benchmark exposes material quality gaps in the historical stored classifications, particularly subthemes and quote fidelity. The final prompt adds a whole-review primary-issue decision order, calibration examples for negation/contrast/mixed/neutral sentiment, distinctions for no-show versus late arrival, unresolved repair versus poor work quality, concrete app malfunction versus generic app mentions, primary versus secondary issues, quote relevance, conservative retention signals and the use of Other/Not mentioned when evidence is insufficient. The parser also adds bounded quote-to-subtheme relevance checks and explicit-negation safeguards for selected recognised subthemes. These prompt changes are synchronized and regression-tested, but **their effect on actual model accuracy is not measured until a live Ollama run is completed and independently evaluated**.


## Final correction pass addendum

- Python tests: **42/42 passed**.
- JavaScript workflow-node tests: **88/88 passed**.
- Python/JavaScript parity: **880/880 checks, 0 mismatches**.
- Protected workflow verifier: **all checks passed**; 15 nodes, 12 connection groups, protected settings/connections/mappings unchanged.
- Prompt and parser embedded/source synchronization: **passed**.
- Benchmark evaluation remains retrospective and unchanged: theme 31/50 (62%), subtheme 18/50 (36%), sentiment 47/50 (94%), exact quote substring 27/50 (54%); 39/50 historical cases have at least one mismatch.
- No live Ollama inference, n8n execution, Google Sheets write, or browser dashboard test was possible.


## 2026-12-06 final correlation-safety correction

The `Parse Analysis` Code node no longer falls back to array position when n8n `pairedItem` metadata is absent or ambiguous. It accepts only an unambiguous source link (single item index / single `pairedItem` object with a valid item index and input 0 or unspecified). Missing, malformed, ambiguous, wrong-input and out-of-range links are quarantined as `Pairing error` / `Incomplete`; the model-echoed `reviewId` is checked only after the independent source link is established. A malformed non-JSON response remains `Parse failed` and carries no review analysis.

Regression coverage was expanded for missing, ambiguous, invalid, out-of-range, reordered, mismatched and extra outputs. The ordinary parser test harness now supplies simulated n8n `pairedItem` metadata; dedicated negative tests deliberately omit or corrupt it. The workflow JSON's embedded `Parse Analysis` code was synchronized to the maintained source file.

**Final rerun on 2026-12-06:** Python **42/42**, JavaScript workflow-node **88/88**, JS/Python parity **880 checks / 0 mismatches**, Python compilation PASS, workflow JSON parse PASS (15 nodes), protected structure verifier PASS. The verifier confirms only the permitted `Parse Analysis` Code node changed in the workflow; all other node identities/settings, connections, credentials, Google Sheets IDs/tabs/schemas/mappings/append behaviour and source ReviewID/ReviewText snapshot remain protected.

**Important live-validation boundary:** static tests prove the parser's fail-closed behaviour when `pairedItem` is absent, but they do not prove that the user's actual n8n Basic LLM Chain execution propagates `pairedItem` as expected. Import and run a small 2–3 review batch in the target n8n instance; confirm `Parse Analysis` reports `pairingMethod=pairedItem` and `pairingStatus=Verified` for correctly linked responses before processing a large batch. If the node does not preserve links, fix the n8n item-linking path; do not reintroduce positional fallback. No live Ollama inference or model-accuracy score is claimed.

## 2026-12-06 prompt clarity refinement

The maintained prompt and embedded n8n `Basic LLM Chain` prompt were refined in one targeted pass. Duplicated sentiment/retention guidance was consolidated; quote copying now explicitly says to locate and copy source words rather than compose a paraphrase; explicit improvement suggestions are directed to `unmetNeed`; and severity-3 wording for explicit price increases now matches the existing deterministic parser rule. The theme taxonomy and all 20 output keys/order remain intact. The JavaScript prompt assertions were updated to test the refined wording; no Google Sheets schema, mapping, connection, credential, node identity, or parser implementation was changed in this prompt pass.

**Post-refinement verification:** Python **42/42**, JavaScript workflow-node **88/88**, Python/JavaScript parity **880 checks / 0 mismatches**, Python compilation PASS, prompt-to-workflow exact synchronization PASS, 20-key order PASS, and protected structure verifier PASS. The verifier confirms 15 nodes, 12 connection groups, protected workflow settings/connections/credentials, Google Sheets schemas **25/16/7**, and unchanged 110-row ReviewID/ReviewText snapshot.

**Still unverified:** These are static and offline regression checks. They do not prove that `qwen2.5:3b` will now produce better quotes or extraction fields. Run the same five real test reviews through the target n8n/Ollama workflow and inspect the raw LLM output plus parsed Evidence Log before processing the 1,480 eligible source reviews.
