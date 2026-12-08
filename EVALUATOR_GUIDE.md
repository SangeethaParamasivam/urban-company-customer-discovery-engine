# Evaluator guide

## Honest status
- **No public workflow deployment exists.** There is no hosted n8n URL, and none is claimed. The GitHub repository alone does not satisfy a "link where the workflow can be tested" requirement.
- The workflow reads a **private Google Sheet**, uses a **Google OAuth credential** and a **local Ollama model**. An evaluator therefore cannot run it without their own setup (or access granted by the author).
- Nothing in this package was executed live: no n8n run, no Google Sheets write, no Ollama call, no browser session. Everything below marked "offline" was actually run (see `TEST_REPORT.md`).

## Path A - offline verification (no accounts, about 5 minutes)
```bash
cd discovery-engine
python -m unittest discover -s tests -v          # Python rules, enrichment, dashboard-data reconciliation
node workflows/tests/test_workflow_nodes.js      # runs the actual Code-node sources and checks workflow JSON sync
python scripts/verify_protected_structures.py    # node IDs, credentials, connections, Sheets schemas, source reviews unchanged
```
These exercise the real Code-node sources with real reviews from the data (refrigerator "problem resurfaces", double no-show, urgent-reliance warning, ease-of-use praise).

## Path B - dashboard on the local snapshot (no credentials)
Follow README "Launch the dashboard". It shows the 110-row snapshot (38 Valid / 58 Incomplete / 14 Excluded / 9 aggregate groups) and the five sections: Overview, Problem landscape, Repeat-booking signals, Voice of customer, Method & limitations.

## Path C - run the workflow yourself in n8n (needs your accounts)
**Prerequisites:** n8n (cloud or self-hosted); a Google account for Sheets OAuth; Ollama running with `ollama pull qwen2.5:3b`, reachable from n8n.

1. **Import** `discovery-engine/workflows/Urban Company Customer Discovery Engine FINAL - PART 1 COMPLETE.json` (15 operational nodes; disconnected sample fixtures removed).
2. **Create your own spreadsheet** with these four tabs. Headers must match exactly (spelling, case, order):
   - `N8n-testdata` (input): `Title`, `Review`, `Review URL`, `Rating`, `Source`, `Date`
   - `Analysis_Results` (16): `Theme`, `Subtheme`, `Mentions`, `NegativeMentions`, `PositiveMentions`, `NeutralMentions`, `AverageSeverity`, `ThemePriorityScore`, `CustomerNeeds`, `CustomerExpectations`, `PainPoints`, `UnmetNeeds`, `ReturnBookingSignals`, `Alternatives`, `SampleQuotes`, `AverageOpportunityScore`
   - `Evidence_Log` (25): `ReviewID`, `ReviewText`, `Source`, `Date`, `ReviewURL`, `Rating`, `Theme`, `Subtheme`, `Sentiment`, `CustomerNeed`, `Expectation`, `Trigger`, `PainPoint`, `Experience`, `RepeatBookingImpact`, `RepeatBookingReason`, `NonReturnSignal`, `ReturnBehaviour`, `Alternative`, `UnmetNeed`, `SegmentContext`, `OpportunityScore`, `EvidenceQuote`, `Confidence`, `HumanReviewFlag`
   - `Bias_Analysis` (7): `TotalAnalyzedReviews`, `NegativeReviews`, `PositiveReviews`, `NeutralReviews`, `SentimentDistribution`, `BiasObservation`, `ValidationMethod`
3. **Load the sample input:** paste `discovery-engine/sample_input/n8n_testdata_sample_8_real_reviews.csv` (8 real reviews already in the project data, original text and IDs) into `N8n-testdata`. Leave output tabs with headers only.
4. **Credentials:** create *Google Sheets OAuth2 API* and *Ollama API* credentials in your n8n. Open each of the four Google Sheets nodes (`Get row(s) in sheet`, `Analysis_Results`, `Evidence-Log`, `Bias_Analysis`) and select your credential and your spreadsheet/tab. This edits only your imported copy; the repository JSON is unchanged. Open `Ollama Chat Model` and select your Ollama credential (model `qwen2.5:3b`).
5. **Execute** the workflow manually.
6. **Inspect the results:**
   - `Evidence_Log` should contain one row per processed review (25 columns). Rows the validator rejects show `HumanReviewFlag` text and `Confidence` = Low; they are **not** counted in aggregates.
   - `Analysis_Results` and `Bias_Analysis` contain Valid records only; with 8 sample reviews expect only a few rows, possibly none.
   - `OpportunityScore` is empty by design; `ReturnBehaviour` entries read "Customer-reported past: ..." or "Intention: ...".
7. **Before any re-run,** clear or back up the three output tabs; the output nodes append.

Local models are not perfectly repeatable even at temperature 0, so exact model wording and the number of Valid rows can differ between runs. The deterministic rules (quote check, grounding, severity, taxonomy, repeat signals) are what the offline tests pin down.

## Giving evaluators live access (not done; your decision)
Options, with their trade-offs:
- Share a **view-only copy** of the Evidence_Log/Analysis_Results/Bias_Analysis tabs (no credentials) so evaluators can inspect real output.
- Point the dashboard at that copy with a **read-only** service account, or use the CSV snapshot.
- Record a screen capture of an import-and-run on your own n8n.
- Hosting the workflow for evaluators would require your n8n instance plus a model endpoint they can reach (a local Ollama on your laptop is not reachable). Replacing the model node would be a workflow change and was not made.
Never share your OAuth tokens, service-account JSON or private spreadsheet edit access to satisfy this requirement.


## Offline AI-quality benchmark

From `discovery-engine`, run:
```bash
python scripts/evaluate_manual_benchmark.py
```
This compares the stored historical Evidence Log fields with the assistant-authored 50-case draft benchmark. It writes `data/audit/manual_benchmark_evaluation.json`, per-case results and three confusion matrices. The script does not call Ollama. The labels require independent human adjudication; do not present these retrospective scores as live-model accuracy.
