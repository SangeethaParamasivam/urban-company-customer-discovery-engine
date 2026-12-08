# Synthetic Test-Case Specification

> Current version: v2. v1 cases are preserved; v2 targeted-correction cases are documented at the end.

All cases below are synthetic. They must not be inserted into the live Google Sheet, dashboard datasets, or repository data files.

Test method: import the revised workflow only into a non-production n8n workspace, use a synthetic Google Sheet or pinned test data, and run manually. No case was executed during this task.

| ID | Synthetic Input | Expected Output | Verifies |
|---|---|---|---|
| TC-01 | Four reviews: `instahelp experience was fine`, `INSTA HELP`, `Insta-Help`, and `insta help`. | All four are excluded by `Filter InstaHelp`; `Limit` receives zero records. | Case-insensitive filtering and all three spelling variants. |
| TC-02 | One review: `The cleaner arrived on time and fixed the issue.` | One record passes the filter and reaches the LLM chain. | Genuine non-InstaHelp reviews are not over-filtered. |
| TC-03 | Review with `Title` and `Review`, but no `Rating` field. | `Clean Reviews` emits `rating: ""`; `Evidence Log` writes a blank rating, not `0`. | Missing rating is preserved. |
| TC-04 | Row with `Title = "Good service"`, no `Review` text. | `reviewText` becomes `Good service`; record is processed. | Title-only rows are retained. |
| TC-05 | Batch of rows where every `Title` and `Review` is blank. | `Clean Reviews` throws `Clean Reviews produced 0 usable records; check source headers...`. | Silent zero-output failure is prevented. |
| TC-06 | One blank row and one valid review in the same batch. | Blank row is dropped; valid row continues through the workflow without a node failure. | Mixed-batch resilience. |
| TC-07 | Row with `reviewId = RID-1` and URL containing `reviewId=RID-URL`. | Output `reviewId` is `RID-1`. | `existingId` precedes URL. |
| TC-08 | Row with no `reviewId` and URL `https://example.test/review?reviewId=ABC%20123`. | Output `reviewId` is `ABC 123`. | URL fallback and URL decoding. |
| TC-09 | Two rows with the same `reviewId = RID-9` and different text. | `Remove Duplicates` keeps one record for that ID. | Existing single-run deduplication still operates. |
| TC-10 | 151 synthetic non-InstaHelp reviews. | `Limit` outputs 150; `Bias Analysis` states that the 150-record limit truncated 1 filtered record. | Limit and truncation disclosure. |
| TC-11 | LLM response: a fenced `json` block with all required keys and a verbatim quote. | `Parse Analysis` returns `analysisStatus = Valid` and `humanReviewFlag = ""`. | Fenced JSON parsing and valid record handling. |
| TC-12 | LLM response: `This is not JSON`. | `analysisStatus = Parse failed`; `parseError` explains no JSON object was found; `humanReviewFlag` starts with `Review - Parse failed`. | Malformed JSON is flagged, not accepted. |
| TC-13 | Valid JSON missing `painPoint` and `segmentContext`. | `analysisStatus = Incomplete`; missing-field list includes both keys. | Required-field validation. |
| TC-14 | Valid JSON with `severity = 6`. | `analysisStatus = Incomplete`; error mentions invalid severity. | Severity range 0-5. |
| TC-15 | Valid JSON with `severity = ""`. | `analysisStatus = Incomplete`; severity is not silently converted to zero. | Missing numeric severity. |
| TC-16 | Valid JSON with `subtheme = "REPLACE"` and `quote` present verbatim. | `analysisStatus = Incomplete`; error lists the placeholder field. | Placeholder detection. |
| TC-17 | LLM response equal to the full default-output object. | `analysisStatus = Incomplete`; error includes `Suspicious default-value echo`. | Default-value hallucination detection. |
| TC-18 | Review text `The cleaner arrived late.`; LLM quote `The cleaner was delayed.` | `analysisStatus = Incomplete`; quote is preserved unchanged; error says quote was not verified. | Paraphrased quotes are flagged, not rewritten. |
| TC-19 | Review text `The  cleaner arrived on time.`; LLM quote `the cleaner arrived on time`. | `analysisStatus = Valid`; quote passes whitespace/case-normalised verification. | Verbatim quote matching tolerates whitespace and case. |
| TC-20 | LLM theme ` trust & safety ` and sentiment `negative`. | Output theme is `Trust & Safety`; sentiment is `Negative`; record remains `Valid` if otherwise complete. | Theme/sentiment normalisation. |
| TC-21 | Two valid records: theme ` Trust & Safety ` and `trust & safety`, same subtheme `Background verification`, different whitespace. | `Aggregate Results` produces one group with `Mentions = 2`. | Normalised grouping. |
| TC-22 | One Valid record with a verbatim quote, one Incomplete record with a non-verbatim quote, and one Parse failed record, with differing mention counts. | Aggregate includes Valid and Incomplete (`Mentions = 2`), excludes Parse failed, includes only the verified quote in `SampleQuotes`, and sorts by mentions descending. | Inclusion rules, quote gating, and sorting. |
| TC-23 | Two records with `reviewId` versus URL IDs and parser flags, one `Valid` and one `Incomplete`. | `Evidence Log` uses `reviewId` first and preserves each `humanReviewFlag`; `Bias Analysis` includes both records, excludes Parse failed records, and reports upstream counts plus any limit note. | Evidence Log and Bias Analysis integration. |

## Static Checks Already Completed

- Revised JSON is valid UTF-8 JSON.
- 17 nodes and 12 connection groups are preserved.
- Node IDs, names, positions, connections, credentials, and Google Sheets parameters are unchanged.
- The revised workflow contains the intended retry, Ollama option, filter, parser, aggregate, evidence, and bias changes.

## v2 Targeted Correction Cases

These cases are synthetic and were not inserted into any dataset. Execution status: **not executed**. The expected results below are the required runtime outcomes for a non-production test run. TC-19 above documents v1 behaviour and is superseded for v2 by Q2 and Q3.

### Strict Quote Verification

| Test | Source review text | LLM quote | Expected result |
|---|---|---|---|
| Q1 | `The professional arrived late.` | `The professional arrived late.` | Verified; record may remain `Valid` if all other checks pass. |
| Q2 | `The professional arrived late.` | `the professional arrived late.` | Unverified; `Incomplete`; `humanReviewFlag` non-empty. |
| Q3 | `The professional arrived very late.` | `The professional arrived  very late.` | Unverified; `Incomplete`; `humanReviewFlag` non-empty. |
| Q4 | `The professional arrived late.` | `The professional arrived` | Verified, because it is an exact contiguous substring. |
| Q5 | `The professional arrived late.` | `The professional arrived early.` | Unverified; `Incomplete`; `humanReviewFlag` non-empty. |
| Q6 | `The professional arrived late.` | Empty quote | `Incomplete`; `humanReviewFlag` non-empty. |

### Theme Allowlist

| Test | Input theme | Expected result |
|---|---|---|
| T1 | `Trust & Safety` | Valid. |
| T2 | `trust & safety` | Normalised to `Trust & Safety`; valid. |
| T3 | `BOOKING & AVAILABILITY` | Normalised to `Booking & Availability`; valid. |
| T4 | `Random Category` | `Incomplete`; `humanReviewFlag` non-empty; value preserved as `Random Category`. |
| T5 | Empty theme | `Incomplete`; `humanReviewFlag` non-empty. |

### Sentiment Allowlist

| Test | Input sentiment | Expected result |
|---|---|---|
| S1 | `Positive` | Valid. |
| S2 | `positive` | Normalised to `Positive`; valid. |
| S3 | `MIXED` | Normalised to `Mixed`; valid. |
| S4 | `Very Happy` | `Incomplete`; `humanReviewFlag` non-empty; value preserved as `Very Happy`. |
| S5 | Empty sentiment | `Incomplete`; `humanReviewFlag` non-empty. |

### Combined Validation

| Test | Input | Expected result |
|---|---|---|
| C1 | Source `The professional arrived late.`; exact quote; theme `Random Category`; sentiment `Positive`; all other fields otherwise valid. | Final `analysisStatus = Incomplete`; `humanReviewFlag` non-empty; theme preserved as `Random Category`; quote remains available but the record is not `Valid`. |
| C2 | Source `The professional arrived late.`; quote `The professional arrived early.`; theme `Trust & Safety`; sentiment `Negative`; all other fields otherwise valid. | Final `analysisStatus = Incomplete`; `humanReviewFlag` non-empty; invalid quote retained; valid theme and sentiment do not override the quote failure. |

### v2 Test Status

- All v2 cases are documented only.
- No workflow, node, or external LLM was executed.
- These are expected results, not observed runtime results.
