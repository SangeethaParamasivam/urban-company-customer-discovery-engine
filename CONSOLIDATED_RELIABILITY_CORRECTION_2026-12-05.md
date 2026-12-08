# Consolidated AI Reliability Correction — 2026-12-05

Targeted correction of the existing n8n workflow and project. Not a rebuild.

## 1. Version control

| Item | Value |
|---|---|
| Working copy supplied | `UrbanCompany_Customer_Discovery_Engine_FINAL_TARGETED_CORRECTIONS_2026-12-05.zip` |
| SHA-256 before changes | `7334db04554741dcb9849ef32c0554d4add02344c88bd6366728a032a762418b` |
| Workflow ID / name | `QBewLMrnyPtMVdtk` / "Urban Company Customer Discovery Engine FINAL - PART 1 COMPLETE" |
| Nodes / limit | 15 nodes, `Limit` = 600, Ollama model `qwen2.5:3b` |
| Embedded code | `Parse Analysis` byte-identical to `workflows/src/parse_analysis.js` (SHA-256 `2bd3bbdc…07d7`) with the subscription-renewal fix from the earlier five-record cycle already present; 60 JS tests |
| Untouched backup | The original ZIP was copied unmodified before any edit. The six modified project files are also preserved under `audit/pre_consolidated_2026-12-05/`. |

**The saved approved baseline `…FINAL_APPROVED_2026-12-05.zip` was not available in this session**, so the two could not be compared hash-for-hash. The supplied ZIP was used as the sole working copy; no files were merged from any other version. It is the later of the candidates seen (60 tests, five-record fixes present, 15-node workflow). If it is not the approved baseline, compare `audit/pre_consolidated_2026-12-05/` against it before adopting this package.

## 2. Input-to-output pairing investigation

* The workflow passes `Limit → Basic LLM Chain (v1.9) → Parse Analysis`. The chain prompt is evaluated **per input item** (`{{ $json.reviewText }}`), and each item is sent as a separate model request with no shared conversation or memory, so reviews are analysed independently. **No Loop Over Items node was added**: nothing in the current execution semantics requires one.
* The old parser paired response N with `Limit.all()[N]` by position alone. Position is only correct if every item yields exactly one response, in order. If any item errors or is skipped, or the chain reorders under parallel batching, every later response is attached to the wrong review, and nothing would detect it.
* I could not confirm from the n8n source or by running n8n whether, in the user's version, `Basic LLM Chain` output rows always carry `pairedItem` metadata, or how they behave after a failed item. So the design does not rely on either.

**Safeguard implemented (deterministic):**
1. The prompt now carries the review ID in the INPUT section (already did) **and** pre-fills `"reviewId": "{{ $json.reviewId }}"` as the first key of the required JSON (now 20 keys), with an explicit instruction to copy it exactly.
2. `Parse Analysis` resolves the source review via n8n `pairedItem` when present (single, valid, same-input link) and falls back to array position otherwise. The method used is recorded internally (`pairingMethod`).
3. The echoed `reviewId` must equal the resolved original review's `reviewId` exactly. A missing, empty, different or unknown ID, or a response with no original review, is **quarantined**: all analytic fields become `Not mentioned`, the record is reported as `Incomplete` (so the unchanged Bias Analysis/Aggregate nodes exclude it), the human-review flag reads `Review - Pairing error: …`, and the raw model text is kept internally only. A mismatch never gets "rescued" by looking up the echoed ID elsewhere.
4. `reviewId`, `pairingStatus`, `pairingMethod`, `echoedReviewId`, `auditWarnings` and `rawLLMResponse` are intermediate-only. `Evidence Log`, `Aggregate Results` and `Bias Analysis` use explicit mappings, so none reach Google Sheets (tested: 25 Evidence_Log keys, same names and order).

**Operational risk to watch:** the strict check means a model that fails to copy the ID will lose its record (to quarantine, not to a wrong review). The ID is pre-filled in the prompt template to make copying near-trivial for `qwen2.5:3b`, but the live copy-rate is untested.

## 3. Validation redesign

* **Core fields** (theme, subtheme, sentiment, exact relevant quote, correct correlation): any invalid, missing, placeholder, contradictory, unsupported or mismatched core field → `Incomplete`, excluded from valid aggregates. Exact-substring quote verification, quote-relevance, explicit-negation, subtheme-evidence and taxonomy checks are unchanged.
* **Optional fields** (customerNeed, expectation, trigger, painPoint, experience, unmetNeed, alternative, segmentContext): grounded individually. An unsupported one is replaced with `Not mentioned` and an audit warning (including what the model said) is recorded internally. The `rejected.length >= 2` rule is **removed**. Missing optional keys are normalised; placeholders in optional fields are discarded with a warning.
* **Fabricated events:** on top of concept-overlap grounding, an optional field may not state a cancellation, refund, repair/fix, rude/unprofessional conduct, damage, no-show, subscription, renewal or support-refusal event unless that event literally appears in the review. This blanks invented experiences even when they share generic words with the review.
* Model-supplied repeat-booking, severity, opportunity and confidence values were already ignored (recomputed deterministically); a model omission of those keys is now a warning, not a failure. Confidence is still derived: High only with no rejected optional field and ≥2 grounded.
* Non-Latin review text: optional fields cannot be machine-verified, so those records remain `Incomplete` for human review, as before.

## 4. Sentiment contradiction (gap closed)

The old regression deliberately let a positive review labelled Negative pass as Valid; that acceptance is removed.

* *Clearly positive-only* (strong praise; no negation, contrast, complaint, suggestion or problem wording at all) labelled **Negative** → `Incomplete`, human review.
* *Clearly negative-only* (two or more complaint markers, or one without contrast wording; no praise; no negated complaint such as "not bad", "no issues") labelled **Positive** → `Incomplete`, human review.
* Mixed, negated, sarcastic, historical or ambiguous text is never flagged or reclassified. The model's label is **never overwritten**; the contradiction is shown in the human-review flag. Contradictory records cannot enter valid aggregates or valid Bias counts.
* Probe on the 110 stored real reviews with their stored labels: 0 flagged (no false positives). With every label deliberately inverted: 41/110 flagged, i.e. the check is deliberately conservative and will miss many contradictions. The stored labels are not human-adjudicated, so these are indicative counts only.

## 5. Subscription-renewal grounding

* Equivalences: subscription / subscriptions / subscribed / subscribe / membership; renew / renewed / renewing / renews / renewal / auto-renew; plan counts only next to a renewal word ("renew the same plan", "plan renewal"), never "plan to / plan on …".
* A trigger mentioning subscription or renewal is accepted (or recovered when omitted) only if the review supports **both**. Any other optional field that mentions subscription or renewal needs the matching event in the review.
* Python `discovery_rules.py` concept groups mirror the JS; 880/880 JS-Python grounding parity and the grounded/rejected/empty counts (256/129/495) are identical before and after.

## 6. Changed files

| File | Change |
|---|---|
| `discovery-engine/workflows/src/parse_analysis.js` | Pairing, core/optional validation, sentiment contradiction, renewal equivalences, event guard |
| `discovery-engine/workflows/src/prompt.txt` | reviewId echo section, 20-key template, checklist |
| `discovery-engine/workflows/Urban Company … PART 1 COMPLETE.json` | Only `Parse Analysis` `jsCode` and `Basic LLM Chain` `text` changed (synced to the two files above) |
| `discovery-engine/workflows/tests/test_workflow_nodes.js` | Harness and five-record fixture echo reviewId; 4 tests updated deliberately; 27 added |
| `discovery-engine/scripts/discovery_rules.py` | Two concept groups (subscription, renewal), parity only |
| `discovery-engine/tests/test_pipeline.py` | 2 Python tests added |
| `CONSOLIDATED_RELIABILITY_CORRECTION_2026-12-05.md`, `audit/pre_consolidated_2026-12-05/` | This report; originals of the six files above |

Tests changed on purpose because they encoded the old behaviour: "marks Incomplete when two or more fields are unsupported" (now: stays Valid, fields blanked), "does not reject sentiment using keyword-only contradiction checks" and "Sentiment remains interpretive…" (now: clear contradictions flagged), and the aggregate-exclusion test (now uses a core defect to make a record Incomplete).

## 7. Test report (actual runs, offline)

| Suite | Result |
|---|---|
| JavaScript workflow-node tests | **87 / 87 passed** (60 existing, of which 4 updated as above, + 27 new) |
| Python unit tests | **42 / 42 passed** (40 existing + 2 new) |
| JS–Python grounding parity | **880 / 880** (0 mismatches) |
| `verify_protected_structures.py` | **13 / 13 PASS** |
| Independent structural diff, original vs corrected workflow | Only `Parse Analysis.jsCode` and `Basic LLM Chain.text` differ |

## 8. Protected-structure verification

Unchanged and verified: workflow ID, 15 node IDs/names/types/positions/credential references, all connections, workflow-level settings, every non-code node parameter other than the LLM prompt text, `Clean Reviews`/`Aggregate Results`/`Evidence Log`/`Bias Analysis` code (SHA-256), spreadsheet ID `1azR57gJ…5T-uFpgbM`, tab IDs `1976176057` (Evidence_Log, 25 columns), `1337009349` (Analysis_Results, 16), `323234519` (Bias_Analysis, 7). The three Google Sheets node definitions are **byte-identical** to the original (JSON compared). `Limit` 600, duplicate key, InstaHelp exclusions and `qwen2.5:3b` unchanged. Source review IDs/text in `evidence_log.csv`: 110 rows, digest unchanged. No synthetic reviews were added.

## 9. Five-case regression (real reviews; model outputs are the ones recorded in the existing five-record regression)

| # | Case | Result |
|---|---|---|
| 1 | Subscription price increase | Valid · Pricing & Transparency / Price Increase · Negative · trigger `Subscription renewal` (also recovered when the model omits it) · exact quote `increased the price by almost 1500 when trying to renew the same plan.` |
| 2 | Unresolved refrigerator repair | Valid · Service Experience / Unresolved Repair · Negative · renewal trigger → `Not mentioned` · quote `problem still wasn’t fixed` |
| 3 | Professional no-show | Valid · Booking & Availability / Professional No-Show · Negative · renewal trigger → `Not mentioned` · quote `The help assigned didn't turn up` |
| 4 | Positive app usability | Valid · Convenience / Ease of Use · Positive · quote `the app interface is easy to use` · injected rude/repair/support claims → `Not mentioned` · same review labelled Negative → Incomplete |
| 5 | Bathroom cancellation | Valid · Booking & Availability / Booking Cancellation · Negative · unsupported trigger and segmentContext → `Not mentioned` (record stays Valid) · advice to others not read as own non-return · quote `They cancel bookings so casually` |

Also tested: correct ID correlation, deliberately swapped/missing/unknown IDs, `pairedItem` reordering and mismatch, orphan outputs, mixed-sentiment non-flattening, optional-field blanking, fabricated experience, strict quote exactness/relevance, Incomplete exclusion from aggregates and Bias counts.

## 8b. What is deterministic vs what still needs a human

**Deterministic (code, tested offline):** pairing and ID check; exact-substring quote check; quote relevance for recognised subthemes; negation guards; core/optional validation; renewal and event grounding; clear-contradiction sentiment flags; severity (0–4); opportunity left unscored; repeat-booking extraction; exclusion of Incomplete records from aggregates.

**Still judgement / human review:** whether theme and subtheme are the *best* choice (only evidence presence is checked); sentiment for mixed, sarcastic or ambiguous reviews and any contradiction the conservative check misses; free-form subthemes (exact quote kept but never Valid); optional-field wording that shares concepts with the review but overstates it; non-Latin reviews; whether a 3B model copies the reviewId reliably.

The workflow is not perfect and no live accuracy figure is claimed.

## 10. Not tested live

* Live Ollama `qwen2.5:3b` inference, including how often it copies the reviewId and how its outputs change under the new prompt.
* n8n execution: whether `Basic LLM Chain` v1.9 emits `pairedItem`, its behaviour after a failed item, and the pairing/independence conclusions above (reasoned from the code and tests, not observed).
* Google Sheets reads/writes and the unchanged append behaviour.
* Dashboard deployment or browser QA; dashboard data files were not regenerated.
* The Python snapshot pipeline (`enrichment.py`/`discovery_rules.py` used for the dashboard) still applies the old `≥2 rejected fields ⇒ Incomplete` rule; only its grounding concept groups were mirrored. It was left alone because changing it would alter dashboard figures that were not regenerated here.
* The 1,480-record full run (cap 600 per run).

After importing the updated workflow JSON, re-check that `Basic LLM Chain` shows the new prompt (it begins with "REVIEW ID ECHO") and run a small batch; any `Review - Pairing error` flag in Evidence_Log means a response was quarantined.
