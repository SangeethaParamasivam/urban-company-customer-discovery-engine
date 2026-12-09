# Dashboard Integration & Deployment Readiness — Change Report

Date: 9 December 2026
Project: Urban Company Customer Discovery Engine
Scope: final dashboard integration, Streamlit Community Cloud preparation, documentation, verification, packaging.

## 1. What was done

### Dashboard (`discovery-engine/dashboard/app.py`)
- Reworked the Overview to the required headline: **AI-Powered Discovery Engine**, with the supplied supporting description.
- Headline KPI cards are now exactly: **1,480 Reviews Analysed · 1,309 Valid Records · 9 Customer Themes · 27 Subtheme Groups**.
- All four KPI values are derived from the loaded evidence and Valid-only aggregate, not hardcoded.
- Removed the Incomplete/Excluded/secondary KPI cards from the overview. Data-quality limits now live only in **Method & evidence quality**.
- Added an explicit Overview processing caption: 370 individual LLM analyses (105 initially Valid, 265 initially Incomplete), 265 AI-assisted secondary reviews (94 corrected, 171 still Incomplete), 1,110 rule-based, with the statement that secondary review is not a new LLM analysis.
- Renamed the fifth tab to **Method & evidence quality** and added:
  - the full nine-row processing-stage table (370 / 105 / 265 / 265 / 94 / 171 / 1,309 / 1,110 / 1,480), derived per record;
  - a per-record provenance table (72 / 30 / 2 / 1 / 265 / 1,110) derived from `dashboard_provenance.csv`;
  - an explicit non-claims callout (265 is a subset of 370; not independent human adjudication);
  - an explanation of why the 171 unresolved records were not force-labelled.
- Removed the "Latest checkpoint render" banner, which printed a local absolute checkpoint path and described every rendered row as individually analysed.
- Fixed stale caveats: 20 → 27 subtheme groups, and replaced the old "individually analysed" wording with the correct three-method breakdown.
- Kept the existing data layer, validation logic, quote checks, filters, exports and Google Sheets fallback behaviour.

### Deployment readiness
- Removed the dashboard's only displayed absolute local path. All file access uses paths relative to `app.py` (`ROOT / "data" / "public"`, `ROOT.parent / "scripts"`).
- Added root `.streamlit/config.toml` (light theme) so Streamlit Community Cloud applies the intended theme from the repository root.
- `requirements.txt` remains beside `app.py`, which Streamlit Cloud reads first; pins are unchanged (`streamlit 1.40.2`, `pandas 2.3.3`, `plotly 5.24.1`, `gspread 6.2.1`, `google-auth 2.63.1`, `openpyxl 3.1.5`).
- Sanitised `latest_test_run_summary.json` to store a repository-relative checkpoint path.
- Confirmed no credentials, API keys, tokens or service-account files are present in the dashboard, data or requirements.
- Added Streamlit Community Cloud publishing steps to `README.md` and `discovery-engine/dashboard/README.md`.

### Documentation
- Root `README.md`: added section **2b. Publish the dashboard (Streamlit Community Cloud)** with exact repository/branch/main-file-path steps, Python 3.12 guidance, empty-secrets note, URL shape, and an explicit statement that no deployment has been performed from this workspace.
- `discovery-engine/dashboard/README.md`: rewritten for the final 1,480-record state (1,309 / 171 / 9 / 27 / 1,406 quotes / 74 empty), per-record provenance, processing-method breakdown, deployment steps, and accurate limitations. Removed the stale 110-record snapshot and the unverified 5-record smoke-test claims.

### Data
- No dashboard data was rebuilt or overwritten: the existing CSVs already reconcile exactly to `checkpoint_final.jsonl`.
- Re-verified: 1,480 unique IDs in both, 0 missing, 0 extra, 0 duplicates, 1,309 Valid / 171 Incomplete, 9 themes, 27 subtheme groups, 1,309 mentions, 1,406 verified quotes / 74 empty, provenance 72/30/2/1/265/1,110.

## 2. Files changed

| File | Change |
|---|---|
| `discovery-engine/dashboard/app.py` | Overview, KPI, method/evidence section, provenance table, caveat fixes, path cleanup |
| `discovery-engine/dashboard/README.md` | Rewritten final-state and deployment documentation |
| `README.md` | Added Streamlit Community Cloud publishing instructions |
| `.streamlit/config.toml` | New root light-theme config for Cloud |
| `discovery-engine/dashboard/data/public/latest_test_run_summary.json` | Absolute checkpoint path replaced with repository-relative path |

No protected n8n workflow, node IDs, connections, prompts, JSON schema, Sheet tabs/GIDs/columns/mappings, review IDs, review text or source URLs were modified. Original checkpoint and backups were not touched.

## 3. Verification actually run

| Check | Result |
|---|---|
| `python -m unittest discover -s tests` | 42 tests, OK |
| `node workflows/tests/test_workflow_nodes.js` | 88/88 passed |
| `python scripts/verify_protected_structures.py` | All protected-structure checks PASS |
| `python scripts/verify_final_outputs.py` | `"failures": []`, exit 0 |
| `node scripts/verify_checkpoint_records.mjs --checkpoint …/checkpoint_final.jsonl` | 1,480 records, 0 duplicates, 105 LLM / 265 secondary / 1,110 rule-based, 171 flagged |
| Streamlit `AppTest` (`app.py`) | No exceptions; all 5 tabs load; KPIs and both tables match the required figures; quality filter (171) and text search work |
| `streamlit run app.py --server.headless true` | Health endpoint 200, root 200; server stopped afterwards |
| `pip install --dry-run -r requirements.txt` | Resolves successfully |
| Secret scan of dashboard app/data/requirements/config | No keys, tokens, private keys or service-account content |
| Checkpoint ↔ dashboard reconciliation | 0 missing, 0 extra, 0 duplicates |

Not run / not possible here: an actual Streamlit Community Cloud deployment (no GitHub remote or Cloud credentials in this workspace), a live Google Sheets refresh, and the n8n workflow execution.

## 4. Deployment status

**Not published.** No public URL exists yet and none is claimed. The project is prepared and verified for Streamlit Community Cloud. The exact manual steps are in `README.md` §2b:

1. Commit and push to GitHub (requires owner approval — this workspace has no remote).
2. <https://share.streamlit.io/> → Create app → select repo/branch.
3. Main file path: `discovery-engine/dashboard/app.py`.
4. Advanced settings → Python 3.12; Secrets empty.
5. Deploy and copy the `*.streamlit.app` URL.

## 5. Remaining limitations

- 1,110 reviews remain rule-based only; the full 1,480-record individual LLM objective is not complete.
- The 265 secondary reviews are AI-assisted against deterministic evidence patterns, not independent human adjudication; 171 remain Incomplete.
- Public reviews are self-selected and cannot prove 90-day retention or causality.
- `Other / General Experience` remains a large catch-all (947 of 1,309 Valid records).
- No live deployment, live Sheets read or n8n run was performed in this environment.
