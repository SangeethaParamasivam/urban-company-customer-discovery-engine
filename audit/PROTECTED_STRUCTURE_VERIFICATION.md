> **Historical document.** Written during an earlier correction stage. Figures such as 57 Valid / 39 Incomplete / 12 groups are superseded by the final results
> (110-row snapshot: 38 Valid, 58 Incomplete, 14 Excluded, 9 aggregate groups). See `README.md` and `IMPLEMENTATION_NOTE.md` for current status.

# Protected-structure verification report

**Verification date:** 2026-12-03  
**Original archive SHA-256:** `0F71237A259683DF783C5037D4EE27C1CF31E0F3BDCD6C8893479102B12A0254`  
**Main workflow SHA-256 (corrected):** `406E058CE9C86059DCAF1A7B8280977E609F5F1005E08B68F3EE6B12788B11D3`  
**Main workflow size:** 94,509 bytes

## Result

**Verified unchanged.** All protected structures below were compared programmatically against the original workflow JSON and source files.

| Protected element | Verification |
|---|---|
| Spreadsheet/document ID | Exact equality verified; not repeated here |
| Sheet/tab names | Exact equality verified |
| All sheet headers, spelling, case, punctuation and order | Exact equality verified |
| Output schema sizes | Evidence_Log: 25; Analysis_Results: 16; Bias_Analysis: 7 |
| All field mappings and mapping mode | Exact Google Sheets node parameter equality verified |
| Google Sheets node IDs and names | Exact equality verified |
| Google Sheets credential reference | Exact equality verified |
| Ollama credential reference | Exact equality verified |
| All n8n node IDs | 17/17 unchanged |
| Node names, types and positions | Exact equality verified |
| Unrelated workflow connections | Exact equality verified; all 12 connection groups unchanged |
| Workflow settings, active state, tags and metadata | Exact equality verified |
| 600-record Limit node | Still `maxItems: 600` |
| Duplicate removal | Still compares `reviewId` |
| InstaHelp filter | All seven existing string exclusion conditions retained |
| Original review/source data | All included source files checked byte-identical |
| Dashboard sections and functions | Exact tab-section and function inventory unchanged: Overview; Problem landscape; Repeat-booking signals; Voice of customer; Method & limitations |
| Dashboard visual/layout structure | No layout, navigation or chart code was redesigned; only labels/captions changed |

## Exact output tab names and headers

### `Evidence_Log` — 25 columns, unchanged order

`ReviewID`, `ReviewText`, `Source`, `Date`, `ReviewURL`, `Rating`, `Theme`, `Subtheme`, `Sentiment`, `CustomerNeed`, `Expectation`, `Trigger`, `PainPoint`, `Experience`, `RepeatBookingImpact`, `RepeatBookingReason`, `NonReturnSignal`, `ReturnBehaviour`, `Alternative`, `UnmetNeed`, `SegmentContext`, `OpportunityScore`, `EvidenceQuote`, `Confidence`, `HumanReviewFlag`.

### `Analysis_Results` — 16 columns, unchanged order

`Theme`, `Subtheme`, `Mentions`, `NegativeMentions`, `PositiveMentions`, `NeutralMentions`, `AverageSeverity`, `ThemePriorityScore`, `CustomerNeeds`, `CustomerExpectations`, `PainPoints`, `UnmetNeeds`, `ReturnBookingSignals`, `Alternatives`, `SampleQuotes`, `AverageOpportunityScore`.

### `Bias_Analysis` — 7 columns, unchanged order

`TotalAnalyzedReviews`, `NegativeReviews`, `PositiveReviews`, `NeutralReviews`, `SentimentDistribution`, `BiasObservation`, `ValidationMethod`.

### Input tab

`N8n-testdata` is unchanged. Its original spreadsheet/document reference and field mappings were compared byte-for-byte at the parsed node-parameter level.

## Workflow code synchronisation

The following maintained sources exactly match the embedded node bodies in the corrected workflow:

- `workflows/src/parse_analysis.js` → `Parse Analysis`
- `workflows/src/aggregate_results.js` → `Aggregate Results`
- `workflows/src/evidence_log.js` → `Evidence Log`
- `workflows/src/prompt.txt` → `Basic LLM Chain` prompt

Only these code/prompt payloads were updated. Node IDs, node types, node positions, connections, Google Sheets nodes, document references and credential references were not changed.

## Source data integrity

All files under `discovery-engine/data/` and `discovery-engine/golden_set/`, plus the original dashboard `evidence_log.csv` and `analysis_results.csv`, were compared byte-for-byte with the original extraction. No differences were found. Four derived dashboard CSVs were regenerated from the unchanged source snapshot; the original source snapshot files remain intact.

Original copies of all 24 modified project files are stored in `audit/originals/`. The full original file inventory and SHA-256 checksums are stored in `audit/BASELINE_FILE_INVENTORY_SHA256.txt`.
