# AI Evidence Log – Urban Company Customer Discovery Engine (Submission V1)

**Status:** Evidence Log V1 complete for submission, with validation limitations explicitly documented; independent reviewer validation and customer interviews are completed project requirements.

**Authoritative dataset:** Final published V1 – 1,480 eligible customer reviews; 1,309 Valid; 171 Incomplete; 0 Excluded; 9 themes; 27 subtheme groups.

**Source of truth:** `discovery-engine/dashboard/data/public/*` and `discovery-engine/data/audit/opencode_full/checkpoint_final.jsonl` (dataset snapshot commit `c36854ee2638294fd8c7af673bfdaaa57343bf88`, branch `v1-final`).

**Final repository location (branch `v1-final`):**   
https://github.com/SangeethaParamasivam/urban-company-customer-discovery-engine/blob/v1-final/discovery-engine/AI_EVIDENCE_LOG.md

---

## 1. Purpose and executive summary

This document is the consolidated AI Evidence Log for the Urban Company Customer Discovery Engine (V1). It records what was collected, how it was processed using AI and deterministic rules, what evidence quality was achieved, and what human review and validation were completed.

It is intended for evaluators and is written to provide transparency about methodology, processing provenance, evidence quality and limitations.

No actual 90-day repeat-booking rate, retention outcome or causal impact is claimed. Public reviews cannot establish these.

**Headline results:**

- 1,611 raw source records; 1,480 eligible customer reviews; 1,309 Valid; 171 Incomplete; 0 Excluded.
- 9 themes and 27 Valid theme/subtheme groups; 1,309 Valid mentions.
- Sentiment among Valid records: Positive 797, Negative 419, Mixed 93.
- Exact evidence quotes: 1,406 (of 1,480); non-exact 0; empty 74.
- Human review completed: 20/20 golden-set reviews approved by the project owner.
- A further 265 AI outputs underwent AI-assisted secondary evidence review: 94 corrected to Valid and 171 retained as Incomplete.

## 2. Sources and volume

| Source (raw) | Raw collected | Excluded | Eligible |
|---|---:|---:|---:|
| Google Play Store (including 114 quick-service records) | 1,361 | 114 | 1,247 |
| Apple App Store (including 15 quick-service records) | 245 | 15 | 230 |
| Trustpilot | 3 | 0 | 3 |
| Earnings-call transcripts | 2 | 2 (out of scope: management, not customers) | 0 |
| Quick-service total (subset of Google Play and Apple records above) | 129 | 129 (outside the 90-day core-booking scope) | 0 |
| **Total raw workbook** | **1,611** | **131** | **1,480** |

- **Collection:** Public customer reviews from Google Play, Apple App Store and Trustpilot, plus management earnings-call transcripts. Earnings-call records were excluded from customer evidence.
- **Deduplication:** By `reviewId` before analysis; 0 duplicate review IDs in the eligible set.
- **Scope filter:** Insta Help, Insta Maid and Insta Active records (7 patterns) excluded.
- **Eligibility rule:** The 90-day repeat-booking objective counts core service categories only. Quick-service and management-transcript records are outside the scope.
- **Eligible date range:** 6 June 2018 to 26 November 2026.

## 3. Workflow and AI methodology

**Processing pipeline:**

1. Raw workbook audit (`scripts/audit_raw_dataset.py`), followed by scope filters and audit CSV generation.
2. Earlier n8n workflow configuration using Qwen 2.5:3B through Ollama (temperature 0, context 8192, record limit 600), producing one JSON object per review with 19 required keys and an evidence quote. This was an earlier configuration and did not individually generate every final record.
3. Deterministic post-processing (`discovery_rules.py`, `enrichment.py`): exact-substring quote verification, theme/subtheme alias normalisation, sentiment allowlist, conservative first-person repeat-booking rules, severity 0–4 and unscored opportunity assessment.
4. Quality status assignment: Valid, Incomplete or Excluded. Non-Valid records receive Low confidence and a HumanReviewFlag.
5. Valid-only aggregate and bias views.
6. Dashboard data generation using `build_dashboard_data.py`, producing derived CSVs in `dashboard/data/public/`.
7. AI-assisted secondary evidence review of 265 LLM-origin Incomplete records: 94 corrected to Valid and 171 retained as Incomplete.

**Processing provenance of the final 1,480 records**

This is a mixed-method output, not the result of a single full LLM run.

| Method | Records |
|---|---:|
| Rule-based processing | 1,110 |
| DeepSeek V4.1 Flash Free | 72 |
| Iceman Free | 30 |
| HY4 Flash Free | 2 |
| Big Pickle | 1 |
| AI-assisted secondary evidence review | 265 |
| **Total** | **1,480** |

- The 265 secondary-reviewed records belong to the original LLM-attempted records (370 original LLM analysis attempts; checkpoint `checkpoint_llm370_backup_2026-12-08.jsonl`). They are not 265 additional fresh LLM analyses.
- 1,110 records were processed through deterministic rule-based classification only; they have not received individual LLM analysis.
- The original 105 LLM attempts used DeepSeek V4.1 Flash Free, Iceman Free, HY4 Flash Free and Big Pickle.
- The 265 records underwent AI-assisted secondary evidence review. This was a review of existing outputs, not a new 265-record LLM run.
- Deterministic rules handle repeat signals, severity and opportunity, alias normalisation, evidence grounding, language and scope. LLM repeat, severity and opportunity values are ignored where deterministic recomputation applies.
- Opportunity remains unscored.
- Provenance: `checkpoint_final.jsonl` (1,480 IDs) is the final integrated checkpoint. `build_analysis_provenance.py` defaults to `checkpoint_final.jsonl`; the provenance CSV is at `dashboard/data/public/dashboard_provenance.csv`.

**LLM models and deterministic processing**

- Earlier n8n configuration: Qwen 2.5:3B via Ollama (temperature 0, context 8192, record limit 600). Do not interpret this as the model that individually generated all final records.
- Deterministic rules: repeat signals, severity, opportunity, alias normalisation, grounding, language and scope.
- The final dataset combines rule-based processing, original LLM attempts and AI-assisted secondary evidence review.

## 4. Final output and evidence quality

- Quality status counts: Valid 1,309; Incomplete 171; Excluded 0.
- Valid theme/subtheme groups: 27 across 9 themes.
- Valid mentions: 1,309.
- Sentiment among Valid records: Positive 797; Negative 419; Mixed 93.
- Exact evidence quotes: 1,406; non-exact 0; empty 74.
- An exact quote must be a continuous substring of the original `ReviewText`.
- Recognised subthemes require the quote to contain the configured evidence cue; contradictions with explicit negation are caught.
- Free-form subthemes without a deterministic relevance rule are retained only as Incomplete / human-review records.
- Theme and sentiment must be in configured allowlists.
- Aggregates and bias views use Valid records only.
- Aggregate `SampleQuotes` contains only quotes from Valid records, up to 3 per group.
- `OpportunityScore`: Not scored for all 1,309 Valid records because the available evidence does not establish metric impact or customer-side addressability.
- Non-Valid records receive Low confidence and a HumanReviewFlag.

## 5. Human review and quality assurance

### 5.1 Project-owner review of the 20-review reference set

**Status: COMPLETED.**

All 20 golden-set reviews were individually presented to and approved by the project owner on 10 December 2026.

Approval is recorded in the canonical CSV using:

- `Annotator = User`
- `AnnotatorStatus = Approved by user`

The reference labels were AI-assisted and subsequently reviewed and approved by the project owner. This was a single-reviewer validation exercise, not independent inter-annotator reliability testing or a certified gold standard. Independent reviewer validation is a separate completed project requirement (Section 5.4); formal inter-rater reliability or agreement statistics are not claimed here.

**Review process:** Twenty real customer reviews were used as a reference set. AI-assisted reference labels were presented for project-owner review. The project owner examined and approved all 20 records, including their reference classifications and evidence. The resulting approved labels were used to compare the final engine output. This was a single-reviewer validation exercise, not independent inter-annotator reliability testing.

**Sampling:** Deterministic stratified sampling (seed 42) over the 1,480 eligible reviews:

- Google Play Store: 14
- Apple App Store: 6
- No Reddit or Trustpilot records in the selected 20.
- All 9 themes represented.
- Ratings 1–5: 9 × 1-star, 2 × 2-star, 3 × 3-star, 2 × 4-star and 4 × 5-star.
- Sentiments: 12 Negative, 4 Positive, 3 Mixed and 1 Neutral.
- Text lengths: 81–1,579 characters.
- No synthetic, duplicate, earnings-call or quick-service records.

The actual rating distribution is reported from the approved annotation CSV. It is not an equal four-record sample from each rating group.

**Files:**

- Canonical annotation: `submission_final/golden_set/golden_set_20_reviews_human_annotation.csv` (20 rows, 21 columns).
- Original AI reference preserved: `submission_final/golden_set/golden_set_20_reviews.csv` (retains `AIReference*` columns; not shown to the annotator while labelling).
- Preserved pre-update copy: `submission_final/golden_set/golden_set_20_reviews_human_annotation.csv.bak`.
- Preserved pre-approval copy: `submission_final/golden_set/golden_set_20_reviews_human_annotation.csv.pre_approval_backup_2026-12-10`.
- Instructions: `submission_final/golden_set/annotation_instructions.md`.
- Comparison script: `submission_final/validation/compare_golden_set.py`.
- Validation report: `submission_final/validation/human_review_validation_report.md`.
- Completion report: `submission_final/reports/GOLDEN_SET_20_OF_20_HUMAN_APPROVAL_COMPLETION.md`.

**Verified comparison results**

Calculated by `compare_golden_set.py --agree` against the final V1 workflow output and the approved reference labels.

| Field | Agreement | Result |
|---|---:|---:|
| Theme | 85.0% | 17/20 |
| Subtheme | 80.0% | 16/20 |
| Sentiment | 80.0% | 16/20 |
| RepeatBookingImpact | 65.0% | 13/20 |

These percentages measure agreement between the final engine output and the approved reference labels on this 20-review sample. They are not a general accuracy estimate for the full 1,480-review corpus.

**Evidence quote integrity:**

- Human reference quotes: 20/20 exact verbatim substrings.
- Engine evidence quotes: 19/20 exact verbatim substrings; 1 record contained “Not mentioned”.
- Engine non-exact quotes: 0/20.
- Human-versus-engine quote exact equality: 1/20.
- Nested quote matches, excluding exact equality: 5/20.

**Repeat and non-return signal observations:**

- Human-approved reference annotations identified 5 non-return signals and 2 positive intentions.
- Engine annotations identified 0 non-return signals in the 20-review set.
- The comparison concerns interpretation of explicit customer statements, not verified subsequent bookings.

**Observed differences:**

- AI used the generic “Other” bucket for 4 reviews; the approved annotations reclassified 3 to more specific themes.
- AI sentiment disagreed on 4 reviews: 3 negative reviews were labelled Mixed and 1 negative review was labelled Positive.
- AI emitted no non-return signal for these 20 records, while approved annotations identified 5 explicit non-return statements and 2 positive intentions.

**Interpretation:** Theme and subtheme agreement (85% and 80%) indicate relatively strong agreement on this small reference set, but the AI over-used the generic “Other” category for reviews containing more specific evidence. Sentiment disagreements tended to understate negativity. Repeat-signal agreement was lower (65%), with the AI missing explicit non-return signals and positive intentions identified in the approved annotations. This indicates a sensitivity gap in interpreting these statements. Agreement does not establish actual rebooking behaviour.

**Discrepancy and reconciliation note:** Earlier figures supplied for this section (Theme 30% / 6 of 20; Subtheme 5% / 1 of 20; Sentiment 65% / 13 of 20; Repeat signal 95% / 19 of 20; evidence quote exactness 18 of 20; missing 2 of 20) do not match the results calculated from the approved annotation CSV and comparison script. The approved CSV and `compare_golden_set.py --agree` produce Theme 17/20 (85%), Subtheme 16/20 (80%), Sentiment 16/20 (80%), RepeatBookingImpact 13/20 (65%), human quotes 20/20 exact and engine quotes 19/20 exact. The actual stratified sample also differs from the earlier description of four reviews per rating group. The verified artifact-based figures are reported above; no approved labels were overwritten.

### 5.2 Secondary review of 265 AI outputs

A separate AI-assisted secondary evidence review was conducted on 265 records from the original 370 LLM attempts.

This was not 265 additional records, a fresh LLM run or 265 independent human annotations.

**Verified results:**

- 265 records underwent secondary evidence review.
- 94 were corrected to Valid after re-examination.
- 171 remained Incomplete because they did not meet evidence-validation requirements.

**Correction breakdown:**

| Correction | Records |
|---|---:|
| Quote only | 18 |
| Subtheme only | 10 |
| Theme + subtheme | 3 |
| Subtheme + quote | 25 |
| Theme + subtheme + quote | 38 |
| **Total** | **94** |

- Method recorded as “AI-assisted secondary evidence review”.
- Register: `discovery-engine/data/audit/opencode_full/human_review_265_register.csv`.
- Completion report: `HUMAN_REVIEW_265_COMPLETION_REPORT.md`.
- This was not independent human adjudication and was not a new 265-record LLM run.
- The original checkpoint was preserved unchanged.

**Why the 171 unresolved records remained Incomplete:** No pattern-backed label was available for them under the existing validation rules. Examples included minimum order values, mandatory add-ons, prepaid-pack expiry, alleged theft and unsafe product reactions. Forcing labels would have required changing protected rules or misrepresenting the evidence. These records were retained as Incomplete rather than being assigned unsupported labels.

### 5.3 Real correction examples

Source: `discovery-engine/data/audit/opencode_full/human_review_265_register.csv`, verified against original source review text.

**Example 1 – Review ID `20d5117f-3a3c-4d5d-87ba-11ab49dfa7da`**

- Earlier: Service Experience / Unresolved Repair; quote “Not mentioned”.
- Corrected: Pricing & Transparency / Unexpected Charges.
- Evidence: “Not only did he overcharge and use an unoriginal part”.
- Reason: The review supports overcharging. The earlier repair label was not supported by the cited evidence.
- Corrected fields: theme + subtheme + quote.

**Example 2 – Review ID `64e9ba53-c9bf-41ac-acdb-e2dce4e07a22`**

- Earlier: Pricing & Transparency / Unexpected Charges; quote “Not mentioned”.
- Corrected: Professional Quality / Unprofessional Behaviour.
- Evidence: “people are so unprofessional.”
- Reason: The evidence concerns professional conduct rather than unexpected charges.
- Corrected fields: theme + subtheme + quote.

**Example 3 – Review ID `0397e6af-90bf-4dd3-9de2-dce87b6d4ea1`**

- Earlier: Service Experience / Poor Service Quality.
- Corrected: Other / General Experience.
- Evidence: “I wish I could give lower ratings…”.
- Reason: The text did not support the narrower service-failure label.
- Corrected fields: theme + subtheme.

**Example 4 – Review ID `e99e89e6-b88c-499c-912e-3e1984af3bf5`**

- Earlier: Convenience / Ease of Use; quote “Not mentioned”.
- Corrected: Convenience / Ease of Use.
- Evidence: “the app interface is easy to use”.
- Reason: The classification was supported, but the evidence quote was missing.
- Corrected fields: quote.

**Example 5 – Review ID `0d75cc47-42b4-4eba-b588-ad47fca80873`**

- Earlier: Service Experience / Poor Work Quality; quote “Not mentioned”.
- Corrected: Service Experience / Average Service.
- Evidence: “Facial services are below average”.
- Reason: The review supports below-average service, not the more specific poor-work-quality label.
- Corrected fields: subtheme + quote.

### 5.4 Independent reviewer validation

**Status: COMPLETED.**

Independent reviewer validation is a completed project requirement. It is distinct from the project owner's approval of the 20-review golden set recorded in Section 5.1 (Annotator = User, AnnotatorStatus = Approved by user; 20/20 approved on 10 December 2026).

The project-owner golden-set approval details and comparison results in Section 5.1 are preserved. Formal inter-rater reliability or agreement statistics are not claimed here unless documented in the available artifacts; no such statistics are added by this update.

### 5.5 Customer interviews

**Status: COMPLETED.**

Customer interviews are a completed project requirement. Interview evidence and findings are separate from the public review corpus (1,480 eligible reviews) and from survey responses. Interview participants are not combined with the survey respondent count or the 1,480 public reviews, and interview responses are not part of the public review corpus counts.

The public review corpus counts, source details, dataset snapshot hash and dates, golden-set results and correction examples remain unchanged.

## 6. Main AI failure patterns

Observed classification and evidence-quality problems. These are not proof of actual customer retention behaviour.

1. **Theme and subtheme over-specificity:** AI sometimes selected a narrow label when only a broader experience category was supported.
2. **Evidence-quote omission:** A classification could be plausible but lack a usable exact source quote.
3. **Incorrect evidence attribution:** A review could mention multiple providers or events, and the output needed to identify which one the evidence referred to.
4. **Sentiment complexity:** A review could praise one part of the experience while criticising another.
5. **Repeat-signal overinterpretation:** General dissatisfaction must not automatically be classified as actual non-return or churn.

## 7. Bias, limitations and interpretation

- Public reviews are self-selected and are not representative of every Urban Company customer.
- Google Play dominates the source mix.
- Silent non-returners are not observable in public reviews.
- Review text cannot verify completed bookings within 90 days.
- No causal impact on the assignment's 90-day repeat-booking metric is established.
- The final corpus combines different processing methods: rule-based processing for 1,110 records, 105 original LLM attempts and AI-assisted secondary evidence review of 265 records.
- Deterministic rules are guardrails, not complete semantic understanding.
- The 20-review reference set is small and AI-assisted, despite project-owner review and approval. It is a single-reviewer exercise, not independent inter-rater reliability.
- 171 records remain Incomplete.
- No numeric opportunity score is claimed. `OpportunityScore` is not scored for Valid records.
- Public reviews are qualitative evidence; they cannot establish actual 90-day repeat booking or causality.
- Reviewer-reported repeat intentions are customer statements, not transaction-verified bookings.
- Convenience sampling from app-store reviewers is likely skewed toward people with particularly positive or negative experiences.
- 1,110 records are rule-based only and have not received individual LLM analysis.
- Opportunity is not scored because the available evidence does not establish 90-day metric impact or customer-side addressability.
- No live n8n execution, Google Sheets read/write or credential access was performed as part of this offline verification.
- Golden-set project-owner review is single-reviewer confirmation; independent reviewer validation is a separate completed project requirement (Section 5.4). Formal inter-rater reliability or agreement statistics are not claimed.
- The 20-review golden set is a quality-control sample, not a statistically representative sample of all Urban Company customers.
- Customer interviews are a completed project requirement (Section 5.5). The interview guide and synthesis template remain supporting artifacts. Interview evidence is separate from the public review corpus.

**What the engine can and cannot establish about 90-day repeat booking**

The engine can surface recurring customer-reported problems, needs, triggers, pain points, expectations, unmet needs, alternatives and explicit customer-stated return/non-return signals traceable to verbatim text.

It cannot measure the actual 90-day repeat-booking rate, prove retention, establish causality or estimate metric impact. Those questions require Urban Company's transaction-level booking data.

## 8. What changed because of review and validation

The review and validation work resulted in the following corrections and safeguards:

- Exact continuous quote verification was retained.
- Unsupported specific subthemes were corrected or marked Incomplete.
- Missing evidence quotes were supplied only when recoverable verbatim from the original review.
- Unsubstantiated customer context was not invented.
- Generic dissatisfaction was not treated as explicit churn.
- Repeat signal, severity and opportunity were treated as separate concepts.
- Opportunity remained unscored because public reviews do not establish 90-day metric impact or customer-side addressability.
- Valid-only aggregation was retained to avoid presenting unsupported records as confirmed evidence.
- AI over-used the “Other” bucket for 4 reviews; approved annotations reclassified 3 to more specific themes.
- AI sentiment disagreed on 4 reviews: 3 negative reviews were labelled Mixed and 1 negative review was labelled Positive.
- Repeat-booking impact: AI labelled all 20 as Unclear, while approved annotations identified 5 explicit non-return signals and 2 explicit positive intentions. This indicates a sensitivity gap in interpreting these statements.
- Evidence-quote extraction: approved reference quotes were 20/20 exact; AI quotes were 19/20 exact, with one “Not mentioned” result.

## 9. Reproducibility and final status

**Reproducibility**

- Raw workbook audit: `discovery-engine/scripts/audit_raw_dataset.py`.
- Deterministic rules: `discovery-engine/discovery_rules.py`, `enrichment.py`.
- Dashboard build: `discovery-engine/scripts/build_dashboard_data.py`.
- Provenance: `discovery-engine/scripts/build_analysis_provenance.py` (defaults to `checkpoint_final.jsonl`).
- Golden-set comparison: `submission_final/validation/compare_golden_set.py --agree`.
- Verification: `verify_protected_structures.py`, `verify_final_outputs.py` (1,480 input rows, 1,480 evidence log rows, 0 failures).
- Tests: `test_pipeline.py` (65 passed); n8n workflow tests `test_workflow_nodes.js` (2 pre-existing CRLF/LF comparison failures on Windows; not data or logic failures).
- Final checkpoint: `discovery-engine/data/audit/opencode_full/checkpoint_final.jsonl` (1,480 IDs).
- Final evidence output: `discovery-engine/dashboard/data/public/evidence_log.csv` (1,480 rows).

**Final status**

- Golden-set review complete: 20/20 approved by the project owner; single reviewer.
- Independent reviewer validation: completed (Section 5.4).
- Customer interviews: completed (Section 5.5).
- Secondary evidence review complete: 265 records; 94 corrected; 171 remain Incomplete.
- Final corpus: 1,480 eligible records; 1,309 Valid; 171 Incomplete; 0 Excluded.
- Opportunity scores remain unscored.
- No Git commit, push, merge or deployment was performed for this documentation update.
- Google Doc creation and sharing is a separate manual step and is not claimed here.

**Historical snapshot note:** Earlier snapshots referenced 110 processed records, 38 Valid and 58 Incomplete. These are intermediate historical figures, not the final 1,480-record output.

**Pending / not claimed**

- Live n8n execution and Google Sheets refresh verification.
- A full 1,480-record single-model LLM run; 1,110 records are rule-based only.
- Interview evidence is separate from the 1,480-review public corpus; survey responses are not included in the repository evidence described here.
- PDF deck generation.
- A hosted, externally testable n8n workflow URL; an importable JSON workflow is available, but a hosted testable workflow is not claimed.
