# Urban Company Customer Discovery Engine — Product User Guide

> **Internal prototype.** This is a research and insight-generation prototype built by a Product Manager for Urban Company's Consumer Growth and Product teams. It is not an official Urban Company product, has not been approved or adopted by Urban Company, and is not deployed in production. Treat every output as exploratory input to human research, not as a verified business metric.

## A. Product overview

### What the Discovery Engine is

The Customer Discovery Engine turns public Urban Company customer feedback into an organised, evidence-linked view of what customers talk about. It reads review text, uses a local language model to propose structured fields, validates those proposals with deterministic code, and exposes the result in a Streamlit dashboard.

In practical terms it helps a team answer questions such as:

- Which problems keep appearing in customer feedback?
- What exact words do customers use, and can we show a verbatim quote for every claim?
- Which themes are most frequent in the currently loaded data, and how severe do they look under a fixed rule set?
- Do any reviews contain an explicit signal that the customer will (or will not) book again?
- Where should follow-up interviews, surveys or product experiments be focused?

### Why it was built

Customer feedback is scattered across app stores and review sites. Reading it manually does not scale and is hard to compare over time. The Discovery Engine was built as a lightweight, repeatable way to:

1. Bring review data into one place.
2. Structure it consistently (theme, subtheme, customer need, pain point, repeat signal, and so on).
3. Keep a visible audit trail from each summary back to the original review text.
4. Give PMs and researchers a shared dashboard for exploration.

### The customer research problem it addresses

The engine addresses **qualitative discovery at early scale**: making a large body of unstructured public feedback searchable, themable and quote-checkable while being explicit about what the evidence cannot prove. It is deliberately conservative: unsupported fields are removed, unverified quotes are withheld, and opportunity is not scored.

### Who should use it

- Product Managers working on service experience, trust, pricing and booking flows.
- The Consumer Growth team exploring repeat-booking friction.
- Customer Research teams who need a structured starting point for interviews and surveys.
- Product and Business stakeholders who need a fast, honest summary of what customers are saying.

### How it supports the 90-day repeat-booking metric

The strategic metric this project is oriented around is the percentage of customers who make another completed booking within 90 days of a completed booking (first completed booking in a month, core categories only; InstaHelp quick-service is excluded; redos, warranty claims and refunded bookings do not count).

The Discovery Engine supports this metric **indirectly and qualitatively**:

- It surfaces recurring friction themes (for example price transparency, cancellations, no-shows, unresolved repairs, support handling) that are plausible candidates for affecting whether a customer books again.
- It extracts customer-stated repeat and non-return signals so teams can form hypotheses to test.
- It helps prioritise which themes deserve deeper research and experimentation.

It does **not** measure the 90-day repeat-booking rate. Public reviews are self-selected and qualitative. A review saying "I booked again" is a customer-reported statement, not a transaction-verified booking. A warning such as "don't rely on Urban Company if you need a service urgently" is a stated risk, not verified churn. Establishing actual 90-day retention requires Urban Company's transaction-level booking data, which is not part of this project.

## B. How to use the product

### Configure Your Own Credentials and Run the Engine

This is the shortest safe path for a new user. The engine uses a **local Ollama model**, not Gemini, Groq, OpenAI or any hosted LLM provider, so **no LLM API key is required**. The only accounts and credentials you need are your own n8n instance, your own Google account, and your own Ollama endpoint.

1. **Prerequisites and required accounts**
   - An n8n instance (n8n Cloud or self-hosted) where you can create credentials and import workflows.
   - A Google account that can create or copy a Google Sheet.
   - Ollama installed on a machine or container that your n8n instance can reach (for example, the same machine, a Docker host, or a small server). The `qwen2.5:3b` model needs roughly 2–3 GB of disk and enough RAM to run.
   - Optional: Python 3.12 or 3.13 if you also want to run the Streamlit dashboard.

2. **Obtain the required LLM credential or API key, if applicable**
   - The workflow uses the **Ollama Chat Model** node (`@n8n/n8n-nodes-langchain.lmChatOllama`) with model `qwen2.5:3b`, temperature `0` and an 8192-token context window.
   - Install Ollama from `https://ollama.com`, then run `ollama pull qwen2.5:3b` on the machine that will serve the model.
   - No Gemini, Groq, OpenAI, Anthropic or other hosted-LLM key is used. Do not add one.
   - If your Ollama endpoint is protected by a reverse proxy or gateway, put that gateway's key in the n8n Ollama credential's optional API key field. A normal local Ollama install needs no key. Never paste a key into the workflow JSON.

3. **Where to enter it in n8n**
   - In n8n, go to **Credentials → Create credential → Ollama API** (or open the **Ollama Chat Model** node and click **Create new** under Credential).
   - Set **Base URL** to your Ollama address, for example `http://localhost:11434`. If n8n runs in Docker Desktop, use a host-reachable address such as `http://host.docker.internal:11434`; `localhost` inside the container is the container itself.
   - Add the optional API key only if your endpoint requires one. Save the credential.
   - Open the **Ollama Chat Model** node and select your new credential.

4. **Configure Google Sheets authentication**
   - The four Google Sheets nodes (`Get row(s) in sheet`, `Analysis_Results`, `Evidence-Log`, `Bias_Analysis`) use the **Google Sheets OAuth2 API** credential type.
   - In n8n, create **Credentials → Google Sheets OAuth2 API**, sign in with the Google account that owns or can edit your spreadsheet copy, and grant the Google Sheets scope. Save it.
   - On **n8n Cloud**, n8n provides the OAuth app, so you normally only click **Sign in with Google**.
   - On **self-hosted n8n**, the instance admin must first configure a Google OAuth client (`GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`) or the equivalent n8n Google OAuth setup. Do not paste the OAuth client secret into the workflow file.
   - Select this credential on all four Google Sheets nodes. The imported workflow references the author's credential ID, which will not exist in your instance; n8n will show a missing-credential warning until you reselect your own.

5. **Configure your own spreadsheet and input tab**
   - Create or copy your own spreadsheet with the four tabs and exact headers listed in sections 1 and 2 below. Do not use the author's spreadsheet, and do not add private or customer data to it.
   - The input tab must be named **`N8n-testdata`**. The workflow's read node is configured for that tab (GID `1698001478`).
   - Open each of the four Google Sheets nodes. Under **Document**, choose your spreadsheet (by URL or from the list); under **Sheet**, choose the correct tab for that node.
   - Load `discovery-engine/sample_input/n8n_testdata_sample_8_real_reviews.csv` into `N8n-testdata` for a safe first run, and leave the output tabs with headers only.
   - Do not rename, reorder or add columns to the three output tabs.

6. **Any Ollama setup required by the actual workflow**
   - Install Ollama and confirm it is running with `ollama list` (you should see `qwen2.5:3b`).
   - Confirm n8n can reach the Ollama base URL. If n8n is cloud-hosted, a local Ollama on your laptop is not reachable; use a publicly reachable HTTPS endpoint or run n8n locally.
   - The workflow has no other model provider and no fallback provider. If Ollama is unavailable, the LLM step fails.

7. **Import and execute the workflow**
   - In n8n, choose **Workflows → Import from file** and select `discovery-engine/workflows/Urban Company Customer Discovery Engine FINAL - PART 1 COMPLETE.json`.
   - Re-select the Google Sheets credential on all four Sheets nodes and the Ollama credential on the model node.
   - Click **Execute workflow** (the workflow uses a manual trigger). Inspect the three output tabs.
   - The three output nodes **append**. Back up or clear the data rows beneath the headers before a clean run. The Limit node caps one execution at 600 input records and does not paginate.

8. **Common credential and connection errors**
   - **Missing credential / red warning after import:** the author's credential IDs do not exist in your n8n. Reselect your own credentials on each node.
   - **Google `Document not found`, `403`, or permission denied:** you are signed in with the wrong Google account, the sheet is not shared with that account, or a node still points at the author's spreadsheet. Select your own document on all four Sheets nodes.
   - **`Could not connect to Ollama` / `ECONNREFUSED 127.0.0.1:11434`:** Ollama is not running, the Base URL is wrong, or n8n runs in Docker and `localhost` points at the container. Use a reachable host address.
   - **`model "qwen2.5:3b" not found`:** run `ollama pull qwen2.5:3b` on the Ollama host, then re-run.
   - **n8n Cloud cannot reach a local Ollama:** expose an HTTPS endpoint or run n8n and Ollama on the same reachable network.
   - **Wrong or missing columns:** the tab names and header spelling, order and count must match exactly. Do not reorder or rename columns.
   - **Duplicate or growing output tabs:** expected because outputs append. Back up or clear rows beneath the headers between runs.
   - **Only some rows processed:** the Limit node is 600 per execution; this workflow does not automatically batch through a larger input.

Never commit `secrets.toml`, service-account JSON files, `.env` files or API keys. The repository `.gitignore` excludes these; use n8n's credential manager for runtime secrets.

### 1. Customer feedback input and source data

The workflow reads its input from the Google Sheets tab **`N8n-testdata`**. The columns the cleaning node reads are:

| Column | Required | Notes |
|---|---|---|
| `Title` | Yes (may be blank) | Combined with the review body during cleaning |
| `Review` | Yes | The review text used as evidence |
| `Review URL` | Recommended | Used to extract the review ID and to link back to the source |
| `Rating` | Recommended | Star rating when available |
| `Source` | Recommended | Platform label (for example Google Play Store, Apple App Store, Trustpilot) |
| `Date` | Recommended | Review date as supplied by the source |
| `Review ID` | Optional | Used when a URL is not present; otherwise a stable hash is generated |

A safe 8-review sample in the input format is included at `discovery-engine/sample_input/n8n_testdata_sample_8_real_reviews.csv`. These are real reviews already present in the project snapshot, with original text and IDs.

### 2. Execute the existing n8n workflow

The workflow file is `discovery-engine/workflows/Urban Company Customer Discovery Engine FINAL - PART 1 COMPLETE.json` (15 nodes). The repository does not host a public n8n instance, so you run it in your own n8n.

1. **Import** the JSON into n8n (Workflows → Import from file).
2. **Create your own copy** of the spreadsheet with these four tabs and exact headers (spelling, case and order must match):
   - `N8n-testdata` (input): `Title`, `Review`, `Review URL`, `Rating`, `Source`, `Date`
   - `Analysis_Results` (16 output columns): `Theme`, `Subtheme`, `Mentions`, `NegativeMentions`, `PositiveMentions`, `NeutralMentions`, `AverageSeverity`, `ThemePriorityScore`, `CustomerNeeds`, `CustomerExpectations`, `PainPoints`, `UnmetNeeds`, `ReturnBookingSignals`, `Alternatives`, `SampleQuotes`, `AverageOpportunityScore`
   - `Evidence_Log` (25 output columns): `ReviewID`, `ReviewText`, `Source`, `Date`, `ReviewURL`, `Rating`, `Theme`, `Subtheme`, `Sentiment`, `CustomerNeed`, `Expectation`, `Trigger`, `PainPoint`, `Experience`, `RepeatBookingImpact`, `RepeatBookingReason`, `NonReturnSignal`, `ReturnBehaviour`, `Alternative`, `UnmetNeed`, `SegmentContext`, `OpportunityScore`, `EvidenceQuote`, `Confidence`, `HumanReviewFlag`
   - `Bias_Analysis` (7 output columns): `TotalAnalyzedReviews`, `NegativeReviews`, `PositiveReviews`, `NeutralReviews`, `SentimentDistribution`, `BiasObservation`, `ValidationMethod`
3. **Load the sample input** into `N8n-testdata` and leave the three output tabs with headers only.
4. **Select your own credentials:**
   - *Google Sheets OAuth2 API* on the four Sheets nodes (`Get row(s) in sheet`, `Analysis_Results`, `Evidence-Log`, `Bias_Analysis`), pointing each at your spreadsheet copy.
   - *Ollama API* on `Ollama Chat Model`. The model is `qwen2.5:3b`; run `ollama pull qwen2.5:3b` where Ollama is hosted, and make sure n8n can reach that address. If n8n runs in Docker, `localhost` refers to the container, not your host machine.
5. **Execute the workflow manually** ("When clicking Execute workflow").
6. **Inspect** the three output tabs. Local models are not perfectly repeatable even at temperature 0, so exact wording and the number of Valid rows can vary between runs.

> **Important:** the three output nodes use **Append**. A repeated run adds more rows. Back up or clear the data rows beneath the headers before a clean run. Never delete or rename the tabs or headers.

### 3. How feedback is cleaned, analysed and processed

The workflow follows this path:

```text
N8n-testdata (Google Sheets input)
  -> Get row(s) in sheet
  -> Clean Reviews        normalise text, combine Title + Review, derive ReviewID, drop earnings-call rows
  -> Remove Duplicates    by reviewId
  -> Filter InstaHelp     exclude quick-service (Insta Help / Insta Maid / Insta Active)
  -> Limit (600)          at most 600 records reach the model in one execution
  -> Basic LLM Chain      Ollama qwen2.5:3b, temperature 0: proposes structured fields as JSON
  -> Parse Analysis       deterministic validation and rule-based corrections
  -> Aggregate Results    Valid records only, grouped by Theme + Subtheme
  -> Evidence Log         one row per analysed review (Valid, Incomplete and Excluded)
  -> Bias Analysis        Valid-only sentiment and processing summary
```

What each stage does:

- **Clean Reviews** normalises whitespace and line endings, combines title and review text, extracts a review ID from the review URL (or a stable hash), preserves source/date/rating/URL, and removes earnings-call/investor transcripts.
- **Remove Duplicates** removes repeated review IDs.
- **Filter InstaHelp** removes quick-service records whose title or review matches `Insta Help`, `Insta Maid` or `Insta Active`.
- **Basic LLM Chain** asks the model to return one JSON object per review using only the supplied review text. The model proposes themes, sentiment, quotes and context fields.
- **Parse Analysis** is the safety layer. It validates required keys and allowlists, checks that `EvidenceQuote` is an exact substring of `ReviewText`, grounds analytic fields against the review text, recomputes repeat-booking impact and severity with deterministic rules, normalises theme/subtheme aliases, and assigns quality status and evidence-derived confidence. The model's own repeat, severity, opportunity and confidence labels are not trusted.
- **Aggregate Results** groups only **Valid** records by Theme and Subtheme, counts mentions and sentiment, averages deterministic severity, and keeps at most three verified quotes per group.
- **Evidence Log** shapes one row per analysed review, including Incomplete records, for audit.
- **Bias Analysis** produces a Valid-only summary row.

### 4. How results are written to Google Sheets

| Output tab | Columns | Content | Write behaviour |
|---|---:|---|---|
| `Analysis_Results` | 16 | Valid-only aggregate rows per Theme/Subtheme | **Append** |
| `Evidence_Log` | 25 | One row per analysed review (all quality statuses) | **Append** |
| `Bias_Analysis` | 7 | One Valid-only bias summary row per execution | **Append** |

The workflow does not overwrite existing rows and does not store a run identifier. If you run it more than once, the tabs accumulate rows from every run. See section E for how the dashboard handles this.

### 5. Launch and access the Streamlit dashboard

The dashboard is read-only. It uses local CSV files by default and can optionally refresh from Google Sheets with a read-only service account.

```powershell
# Windows PowerShell, from the repository root
cd discovery-engine\dashboard
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m streamlit run app.py
```

```bash
# macOS / Linux, from the repository root
cd discovery-engine/dashboard
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m streamlit run app.py
```

Open `http://localhost:8501`. Python 3.12 or 3.13 is recommended for the pinned dependency set.

To enable the optional live refresh, create a Google Cloud service account, enable the Google Sheets API, share the spreadsheet with the service-account email as **Viewer**, and supply credentials through `discovery-engine/dashboard/.streamlit/secrets.toml`, `GOOGLE_SERVICE_ACCOUNT_JSON`, or `GOOGLE_APPLICATION_CREDENTIALS`. Never commit secrets. Full setup and troubleshooting are in `discovery-engine/DASHBOARD_GUIDE.md`.

### 6. How to use the dashboard filters and sections

The sidebar has two areas:

- **Data source.** Shows whether the dashboard is displaying local CSV data or the live read-only Google Sheets view, the last successful refresh time, loaded tab row counts (live mode), and the **Refresh from Google Sheets** / **Use local CSV fallback** buttons.
- **Research filters.** 
  - **Evidence quality** defaults to `Valid` only. Options are `Valid`, `Incomplete`, `Excluded`.
  - **Theme**, **Source**, **Sentiment** and **Store rating** are multi-selects. Within one filter, selected values combine with **OR**; different filters and the text search combine with **AND**.
  - **Search original review text** does a literal (non-regex) case-insensitive search of `ReviewText`.

Filter options are populated dynamically from the data currently loaded and from the quality filter you have selected. For example, if only `Valid` is selected, the Theme/Source/Sentiment/Rating lists contain only values present among Valid records. Changing the quality filter re-populates them.

Filters apply to review-level views and charts. The **Problem landscape** aggregate is always Valid-only and does not respond to the sidebar filters.

## C. The five dashboard sections

### 1. Overview

The landing view for orientation and data-source awareness.

- A hero header and a source line showing whether data is local CSV or live Google Sheets, with the last successful refresh time.
- A **Latest workflow smoke test** summary, if `latest_test_run_summary.json` is present. This is a recorded summary of a 5-record smoke run (5 processed, 3 Valid, 2 Incomplete, 3 aggregate groups; Bias_Analysis: 3 Valid, all 3 negative). It is explicitly labelled as a recorded summary, not a live Sheets read, and is not merged into the row-level evidence.
- KPI cards: Raw collected, Eligible feedback, Processed snapshot, Valid evidence, Incomplete, Excluded, Subtheme groups, Reviews in current view.
- An **Evidence funnel** chart: raw → eligible → processed → Valid. In local mode the raw/eligible counts come from the historical workbook audit; processed/Valid come from the current local snapshot. In live mode raw/eligible totals are shown as unavailable because those fields are not in the output tabs.
- **Review-level theme distribution** and **source mix** for the current filter view.
- **Sentiment in the Evidence Log** for the current filter view, plus a Valid-only sentiment statement and a corrected-versus-legacy bias comparison.

### 2. Problem Landscape

The theme and subtheme analysis view.

- A theme selector sourced from the Valid-only aggregate.
- A **subtheme bar chart** and **aggregate table** for the selected theme, showing Mentions, Negative/Positive/Neutral mentions, AverageSeverity, ThemePriorityScore and AverageOpportunityScore.
- This aggregate is **Valid-only** and does not respond to sidebar filters. Incomplete and Excluded records are never counted.
- A breakdown of Evidence Log records for the selected theme **within the current filter view**, so the aggregate can be compared with what the filters are showing.
- Opportunity is not numerically scored. Severity is a separate 0–4 problem-impact triage signal.

### 3. Repeat-Booking Signals

The customer-stated return/non-return view.

- A chart of deterministic `RepeatBookingImpact` labels (Positive, Negative, Mixed, Unclear) for the current filter view.
- Valid-only counts for each repeat signal.
- Counts of records that mention a return reason, a non-return signal, or an alternative.
- A table of reviews with a non-Unclear label.
- A **field coverage** table showing how often trigger, expectation, alternative, unmet need, segment context, return reason and non-return signal are populated.
- A standing warning that the dataset contains no verified booking histories or reliable returner/non-returner cohort; these are customer-stated signals, not actual 90-day behaviour.

The deterministic rule is conservative: Positive requires an explicit first-person future/repeat booking statement; Negative requires an explicit personal stop/switch/uninstall statement or an explicit negative future-reliance warning; Mixed requires both; otherwise Unclear. The language model's repeat labels are ignored.

### 4. Voice of Customer

The evidence-inspection view.

- Newest matching reviews first (by parsed date; undated records last).
- A slider controls how many reviews are displayed (5–50).
- Each review expands to show source, date, rating, segment, eligibility, quality status, quote status and language bucket.
- The **original customer review text** is always shown verbatim.
- The **verified verbatim excerpt** is shown only when `EvidenceQuote` is an exact substring of `ReviewText`. Unverified quotes are explicitly withheld from the verified-quote display.
- Derived context fields (need, expectation, trigger, repeat impact, repeat reason, non-return signal, alternative, unmet need, severity) are labelled as interpretations, not quotations.
- Legacy language-model values are shown side by side with the deterministic values where present.
- A source review link is shown when a valid URL exists.
- A **Download filtered evidence as CSV** button exports the current filtered rows as `filtered_evidence.csv`.

### 5. Method & Limitations

The transparency and methods view.

- Dataset snapshot KPIs and a second evidence funnel.
- **Source coverage** table.
- **Bias: corrected vs legacy** comparison.
- **Quote integrity** scan (verified / unverified / missing) across the loaded evidence.
- **Field completeness** checks for key evidence and aggregate fields.
- **Known data-quality caveats** describing the snapshot, scope, language coverage, duplicate handling, governance and validation limits.
- **Validation approach** and a scope statement clarifying that the engine is a discovery aid, not a retention-measurement or causal-analysis system.

## D. How to interpret the outputs

### Valid records

A record is **Valid** in the dashboard's conservative proxy when all of the following hold:

- It is eligible customer feedback (not an earnings call or quick-service record).
- `EvidenceQuote` is an exact, non-empty substring of `ReviewText`.
- `Theme` is in the canonical theme allowlist and `Sentiment` is one of Positive / Negative / Neutral / Mixed.
- `Subtheme` is non-empty (not `Not mentioned`).
- `Confidence` is `High` or `Medium` (evidence-derived).
- `HumanReviewFlag` is blank.
- Fewer than two analytic fields were rejected by the rule-based grounding check.

Only Valid records feed `Analysis_Results`, the dashboard aggregate and the corrected bias view.

This is an **approximate, rule-based proxy**. The fixed 25-column `Evidence_Log` does not store the workflow's internal `analysisStatus` or missing-key diagnostics, so the dashboard reconstructs quality from the available columns. It is not human validation and not a semantic-model check. Spot-check before relying on it.

### Incomplete records

An **Incomplete** record is eligible customer feedback that fails one or more of the checks above — most commonly an unverified or missing quote, or analytic fields that the review text does not support. Incomplete records are retained in `Evidence_Log` and shown in the dashboard when the quality filter includes them, but they are **not** counted in the Valid-only aggregate or bias view. They carry `Confidence = Low` and a `HumanReviewFlag`.

### Excluded records

An **Excluded** record is outside the customer-feedback scope: an earnings-call/investor transcript or a quick-service record (Insta Help / Insta Maid / Insta Active). Excluded records are retained for audit but are not counted anywhere in the Valid-only views.

### Themes and subthemes

- **Theme** is the higher-level category, drawn from a canonical allowlist (Trust & Safety, Booking & Availability, Service Experience, Pricing & Transparency, Professional Quality, Customer Support, App & Technology, Convenience, Other).
- **Subtheme** is a short label for the specific problem or praise. It is not a fully controlled list. A bounded alias map reduces fragmentation (for example `Unexpected Charge` → `Unexpected Charges`, `Refund not processed` → `Refund Delay`), and known subthemes are reconciled to an expected theme (for example Professional No-Show → Booking & Availability). Unknown free-form subthemes can still require human review. This is a bounded rule map, not a universal taxonomy model.

### Customer evidence and quotes

- `ReviewText` is the evidence. Every analytic claim should be traceable to it.
- `EvidenceQuote` must be copied character-for-character from the review. If it is not an exact substring, the record becomes Incomplete and the dashboard withholds the quote from the verified-quote display.
- Aggregate `SampleQuotes` contains only verified quotes, up to three per group, deduplicated.

### Opportunity scores

Opportunity is **intentionally not scored** in the current release. `OpportunityScore` / `AverageOpportunityScore` are blank or `Not scored`, and the evidence tab shows "Opportunity score: Not scored". The reason is honest scoping: a defensible opportunity score would need independently evidenced frequency, plausible impact on the 90-day completed-repeat metric, and customer-side addressability. Public reviews alone do not establish the latter two. Severity is not a substitute for opportunity.

### Repeat-booking signals

`RepeatBookingImpact` is deterministic:

- **Positive** — an explicit first-person future/repeat booking statement ("I will book again").
- **Negative** — an explicit personal stop/switch/uninstall statement, or an explicit negative future-reliance warning ("don't rely on Urban Company if you need a service urgently").
- **Mixed** — both a positive and a negative signal in the review.
- **Unclear** — no explicit signal. Absence of a signal is not evidence of retention.

`ReturnBehaviour` values begin with `Customer-reported past:` or `Intention:`. They are never transaction-verified bookings. A warning is a stated risk, not verified churn. The engine cannot distinguish actual returners from non-returners, and silent churn is invisible.

## E. Data lifecycle and refresh behaviour

This section describes what the code actually does. Do not assume overwrite, automatic refresh or timestamp-based "latest" selection.

### Input and workflow

- **`N8n-testdata` is the input source.** The `Get row(s) in sheet` node reads this tab. The workflow does not read the original raw workbook directly.
- Records pass through Clean Reviews → Remove Duplicates (by `reviewId`) → Filter InstaHelp → Limit 600 → Basic LLM Chain → Parse Analysis.
- The Limit node caps one execution at **600** records. It does not paginate; it does not automatically process all rows in a larger input.

### Output tabs and append behaviour

- The three output nodes (`Analysis_Results`, `Evidence-Log`, `Bias_Analysis`) use the Google Sheets **Append** operation.
- Outputs are **appended, not overwritten**. Previous run records are retained unless an operator clears or backs up the tabs.
- If the **same `ReviewID` is processed again**, the workflow appends another row for it. There is no run identifier and no in-sheet deduplication.
- Row counts in the output tabs therefore accumulate across runs and are not the same as the number of unique reviews.

### Local dashboard behaviour (default, no credentials)

- The dashboard prefers `dashboard/data/public/dashboard_evidence.csv` and enriches it with the shared deterministic rules.
- If that file is absent, it falls back to `dashboard/data/public/evidence_log.csv` and enriches it in memory.
- It **recomputes** the aggregate, bias, metrics and source views from the same enriched evidence, so the counts stay aligned.
- **Local load does not deduplicate by `ReviewID`.** If the local snapshot contains repeated IDs, they remain.
- `dashboard_metrics.csv` supplies historical raw-workbook audit context (for example raw 1,611 / eligible 1,480). Those raw figures are not derived from the dashboard rows.
- The derived CSVs are loaded through Streamlit's `st.cache_data`. Updating `evidence_log.csv` will **not** change the dashboard unless you rebuild the derived files (see below) and rerun/restart the app.

### Live Google Sheets dashboard behaviour (optional)

When configured and refreshed, the dashboard reads three tabs:

| Tab | Columns | How the dashboard uses it |
|---|---:|---|
| `Evidence_Log` | 25 | Review-level source of truth for the live view |
| `Analysis_Results` | 16 | Schema-checked for diagnostics; **not** used as the dashboard aggregate |
| `Bias_Analysis` | 7 | The last row is used as the legacy comparison |

Live data handling:

- All three tabs are schema-checked against the exact column names, order and count. A mismatch aborts the refresh and falls back to local CSV.
- `Evidence_Log` rows with a blank `ReviewID` are dropped.
- **The live view deduplicates `Evidence_Log` by `ReviewID`, keeping the last occurrence** (`drop_duplicates(subset=["ReviewID"], keep="last")`).
- **"Latest" is determined by sheet row order, not by a timestamp.** The last matching row in the tab wins. If the tab contains multiple runs, this is a best-effort latest view, not a guaranteed single-run snapshot.
- The aggregate and bias view are **recomputed from the deduplicated evidence**. `Analysis_Results` is not trusted as the aggregate.
- Empty `Analysis_Results` and `Bias_Analysis` tabs are accepted if their headers are present; `Evidence_Log` must contain at least one usable row.
- In live mode, raw-workbook and eligible-source totals are shown as unavailable, because they are not present in the output tabs. The dashboard does not mix old local workbook counts into a live view.

### Filters

- Filter options are populated dynamically from the data currently loaded, after applying the evidence-quality filter.
- The aggregate is always Valid-only and independent of the sidebar filters.

### Refreshing the dashboard

- Local mode: local CSV data is cached. It reloads when the Streamlit process reruns (for example after a code change) or restarts. There is no continuous polling.
- Live mode: click **Refresh from Google Sheets** in the sidebar. This clears the cached live read and performs a fresh read-only fetch. **Use local CSV fallback** switches back to the local snapshot.
- A failed refresh shows an error in the sidebar and falls back to local CSV; it does not silently keep stale live data.
- To rebuild the derived dashboard files after changing `evidence_log.csv`:

```bash
python discovery-engine/scripts/build_dashboard_data.py
```

Then restart or rerun the app. Set `UC_DATA_DIR` to point the app at another data folder.

## F. Distinctions you must keep clear

These counts are **not interchangeable**. A new user should not compare them directly.

| Concept | What it means | Where it comes from |
|---|---|---|
| **Raw input records** | Rows in the input sheet (`N8n-testdata`) as provided | Your current spreadsheet (or the historical audit files for the old workbook) |
| **Appended Google Sheets rows** | Cumulative rows written to the output tabs across every run | `Analysis_Results` / `Evidence_Log` / `Bias_Analysis`; includes repeated ReviewIDs |
| **Unique ReviewIDs** | Distinct review identifiers after deduplication | Live dashboard keeps the last occurrence per ReviewID; local CSV does not dedupe |
| **Valid / Incomplete / Excluded** | Derived quality status | The dashboard's conservative proxy (Incomplete/Excluded are retained but excluded from aggregate/bias) |
| **Historical source-workbook figures** | Figures from the original raw workbook audit | `discovery-engine/data/audit/*`; workbook is **not included** and these cannot be regenerated here |
| **Current live Google Sheets figures** | Whatever is in the configured spreadsheet right now | Only visible after a successful live refresh; may differ from all historical figures |
| **Dashboard figures** | Counts computed from the currently configured source | Local snapshot or live `Evidence_Log`, after the rules and dedupe described above |

### Figures that are currently supported

The following figures come from the **110-row local snapshot** (an earlier model run re-validated with the final rules), not from a live Google Sheets read and not from the full raw dataset:

| Item | Value |
|---|---:|
| Processed snapshot rows | 110 |
| Eligible processed rows | 96 |
| Valid | 38 |
| Incomplete | 58 |
| Excluded | 14 |
| Valid-only aggregate groups | 9 (across 6 themes) |
| Quote integrity (verified / unverified / missing) | 65 / 43 / 2 |
| Valid sentiment (negative / positive / neutral) | 37 / 1 / 0 |
| Valid repeat signals (Unclear / Negative / Positive / Mixed) | 37 / 1 / 0 / 0 |
| Valid severity (0 / 1 / 2 / 3 / 4) | 10 / 1 / 4 / 17 / 6 |
| Legacy Bias_Analysis total | 109 |

The **historical raw-workbook audit** figures are 1,611 collected rows and 1,480 eligible customer-feedback rows (2 earnings-call and 129 quick-service records excluded). Those come from `discovery-engine/data/audit/*`, which were produced from a workbook that is not in this repository. They are historical and must not be presented as current live counts.

The full 1,480-record workflow run has **not** been executed in this project. The 110-row snapshot is not the full dataset and is heavily skewed to 1-star reviews, so its sentiment and theme mix are not representative of the customer population.

A separate **5-record smoke-test summary** is displayed in the dashboard when `latest_test_run_summary.json` is present: 5 processed, 3 Valid, 2 Incomplete, 3 aggregate groups; Bias_Analysis counted 3 Valid records, all negative. It is a recorded summary, not a live Sheets read, and its row-level records are not merged into the review explorer.

Never present a historical snapshot figure as a live count, and never treat appended sheet rows as unique reviews.

## G. Troubleshooting

### n8n workflow execution issues

- **Credential errors.** Re-open each Google Sheets node and re-select your own credential. Importing the JSON does not import credentials.
- **Ollama unreachable.** Confirm `ollama list` shows `qwen2.5:3b`. If n8n runs in Docker, `localhost` is the container; use a host-reachable address in the Ollama credential.
- **Execution stops partway.** The workflow has no automatic error-continuation path. A model or API error can stop the run before downstream writes. Fix the error and re-run, remembering that outputs append.
- **Only some records processed.** The Limit node caps a run at 600. This workflow does not paginate through a larger input.

### Google Sheets connection or mapping issues

- **"Document not found" / permission errors.** The repository JSON points at the author's spreadsheet. Use your own copy and re-select it on all four Sheets nodes.
- **Columns do not line up.** Keep the tab names and the exact header names, order and count. Do not reorder, rename or add columns to the three output tabs.
- **Output looks duplicated.** Expected: the output nodes append. Back up or clear data rows beneath the headers between runs.
- **Dashboard live refresh fails.** Share the spreadsheet with the service-account email as Viewer, enable the Google Sheets API, and check the spreadsheet ID. The tab is `Evidence_Log` (underscore) even though the n8n node is named `Evidence-Log`.

### Missing dashboard records

- **Most records are hidden.** The Evidence quality filter defaults to `Valid` only. Select `Incomplete` or `Excluded` to see them.
- **A review is missing in live mode.** Live mode keeps only the last occurrence per `ReviewID`. If multiple runs appended the same review, earlier copies are hidden by dedupe.
- **Local and live views differ.** Local mode reads the committed CSV snapshot; live mode reads the spreadsheet. Local load does not dedupe, live load does.
- **Nothing matches.** Check the Theme/Source/Sentiment/Rating filters and the text search. Within a filter, selections are OR; different filters and search combine with AND.

### Dashboard launch and refresh issues

- **`streamlit` not found / pandas build errors.** Create and activate the virtual environment first, then install `requirements.txt`. Use Python 3.12 or 3.13 for the pinned set.
- **Refresh button is disabled.** Live access is not configured, or the Google client packages are not installed. Check the sidebar message and `DASHBOARD_GUIDE.md`.
- **Updated data not showing.** Local CSV data is cached. Rebuild the derived CSVs with `build_dashboard_data.py`, then restart or rerun the app. Live data refreshes only via the sidebar button.
- **A live refresh error appears.** The dashboard falls back to local CSV and shows the error. Check service-account permissions, tab names, headers and API quota. A schema mismatch is usually a missing/reordered/renamed column.

### Incomplete analysis records

- Many Incomplete records are **expected** with a small local model. Common causes are an `EvidenceQuote` that is not an exact substring of the review, or analytic fields that the review text does not support.
- Review the `HumanReviewFlag` and the original `ReviewText` before reusing any unverified quote.
- To reduce noise, improve the input data quality and re-run; do not edit the fixed sheet schema or the deterministic rules to force records to Valid.

## Related documentation

- `README.md` — product overview, architecture, setup.
- `IMPLEMENTATION_NOTE.md` — what the final completion pass changed and preserved.
- `METHOD_AND_LIMITATIONS.md` — research method, evidence boundaries and caveats.
- `DATA_DICTIONARY.md` — every column and derived field.
- `AI_EVIDENCE_LOG.md` — what the model proposes, what the rules decide, and what remains unverified.
- `TEST_REPORT.md` —what was executed and what was not.
- `discovery-engine/WORKFLOW_GUIDE.md`, `discovery-engine/DASHBOARD_GUIDE.md`, `discovery-engine/RUN_READINESS_CHECKLIST.md` — technical runbooks.
