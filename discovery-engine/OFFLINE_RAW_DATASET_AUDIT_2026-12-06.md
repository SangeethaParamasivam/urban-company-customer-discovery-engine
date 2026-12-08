# Offline Raw Dataset Audit — 6 December 2026

## Scope and boundary

This is a fresh **offline source-data and deterministic-logic audit** of the user's `Urban Company Reviews.xlsx` workbook. It is not an n8n execution and does not contain new LLM inferences. The source workbook is not bundled in this repository. No Google Sheets credentials, Ollama service, or live n8n instance were accessed.

## Source workbook inventory

| Sheet | Data rows | Purpose |
|---|---:|---|
| `Raw_Reviews` | 1,611 | Full collected source review set |
| `N8n-testdata` | 126 | Existing workflow input subset; not the full raw dataset |
| `Test_Reviews` | 28 | Test subset |
| `Evidence_Log` | 110 | Existing processed snapshot |
| `Analysis_Results` | 33 | Existing legacy aggregate rows |
| `Bias_Analysis` | 1 | Existing legacy bias summary |

The `Raw_Reviews` sheet has 10 columns. Required source fields (`Title`, `Review`, `Source`, `Rating`, `Date`, `Review URL`) are present. No source review text was modified.

## Raw data audit

| Metric | Result |
|---|---:|
| Raw source rows | 1,611 |
| Earnings-call / investor-call rows excluded | 2 |
| Quick-service rows excluded | 129 |
| Eligible customer-feedback rows | **1,480 (91.87%)** |
| Duplicate review IDs | 0 |
| Exact normalized text + source + date repeats | 38 extra rows (63 rows in repeat groups) |
| Missing review text | 0 |
| Mean rating | 3.29 / 5 |
| 1-star / 2-star / 3-star / 4-star / 5-star | 613 / 49 / 47 / 61 / 839 |
| Date range | 2018-06-06 to 2026-11-26 |
| Hinglish heuristic matches | 8 |
| Devanagari / other non-Latin-script reviews | 0 / 0 |

Exact-text repeats were retained. Since their review IDs are distinct, automatically deduplicating them could remove different customers who independently wrote the same short text. No duplicate review IDs were detected.

## Deterministic severity audit and correction

The deterministic severity rules were evaluated over all 1,480 eligible reviews. The first pass showed that explicit price increases phrased as “increased the price by …” or “increased the price after … from … to …” were not consistently assigned severity 3. This was a parser-rule gap, not an LLM extraction issue.

The JS parser and its Python mirror were updated with narrowly scoped patterns for explicit price-increase statements. Regression cases were added for both phrasings. The existing conservative rule that a vague statement such as “The price has gone up again” alone is not enough to assign severity 3 remains unchanged.

After the correction, the deterministic severity distribution across the 1,480 eligible source reviews is:

| Severity | Count |
|---:|---:|
| 0 | 1,028 |
| 1 | 7 |
| 2 | 79 |
| 3 | 301 |
| 4 | 65 |

These are **rule-based source-text classifications only**. They are not LLM outputs, human-adjudicated severity labels, or retention-impact measurements. Severity 0 means no configured severity pattern matched; it does not mean the review describes a positive or problem-free experience.

## Dashboard refresh

The dashboard's derived CSVs were rebuilt using:

- the fresh 1,611-row raw-workbook audit; and
- the existing 110-row Evidence Log snapshot.

The dashboard now reports 1,611 collected / 1,480 eligible source records alongside the existing processed-snapshot figures: 110 processed, 96 eligible, 38 Valid, 58 Incomplete, and 14 Excluded. The 38 Valid snapshot records aggregate into 9 subtheme groups. The snapshot has 37 Valid negative, 1 Valid positive, and 37 Unclear / 1 Negative repeat signals.

The dashboard is deliberately **not** showing 1,480 LLM-processed records. Its workflow status continues to say that the full run is pending and live execution has not been performed.

## Tests after the parser correction

| Check | Result |
|---|---|
| Python pipeline tests | 42/42 passed |
| JavaScript workflow-node tests | 88/88 passed |
| JS/Python field parity | 880 checks, 0 mismatches |
| Python compile checks | Passed |
| Protected workflow structure verifier | Passed |
| Google Sheets output schemas | Preserved: Evidence_Log 25, Analysis_Results 16, Bias_Analysis 7 |
| Node count / IDs / connections / settings / credentials / non-Parse code | Preserved by verifier |

## What remains unverified

- No live LLM inference was run against the 1,480 eligible reviews.
- No live n8n execution or Google Sheets writes were performed.
- The existing 110-row Evidence Log is a historical processed snapshot, not a replay of the current parser or the full source workbook.
- The LLM prompt still needs a controlled live quality test on the five known regression reviews before any full batch is trusted.
- A full 1,480-review workflow run remains pending. The workflow's per-run cap is 600, so full processing requires multiple controlled batches and careful output-tab handling.
- Public reviews cannot prove actual 90-day repeat-booking behaviour without transaction data.
