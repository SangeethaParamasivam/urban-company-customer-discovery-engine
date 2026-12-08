> **Historical document.** Written during an earlier correction stage. Figures such as 57 Valid / 39 Incomplete / 12 groups are superseded by the final results
> (110-row snapshot: 38 Valid, 58 Incomplete, 14 Excluded, 9 aggregate groups). See `README.md` and `IMPLEMENTATION_NOTE.md` for current status.

# Dashboard fix handover — 3 Dec 2026

## Changes

- Guarded Streamlit secrets access so the app does not probe `st.secrets` when no secrets file exists; this prevents the noisy missing-secrets error from being triggered during ordinary local use.
- Kept configuration status in the sidebar and removed the duplicate live-refresh error banner from the main page.
- Added high-contrast styles for information, warning, error and success messages, sidebar text, controls, metrics, captions and Plotly chart labels.
- Added row counts for each Google Sheets output tab after a successful live refresh.
- Prevented live refresh metrics from inheriting stale raw-workbook/eligible counts from the local snapshot. Live output-tab views show raw-source totals as unavailable instead of reusing old numbers.
- Made local snapshot labels explicit so the 110-row snapshot is not mistaken for the latest run.
- Added a separately labelled 5-record smoke-test summary transcribed from the actual n8n output shared by the user: 5 processed, 3 valid, 2 incomplete, 3 aggregate groups; the Bias_Analysis view counted 3 valid records, all 3 negative. It is explicitly labelled as a recorded summary, not a live Sheets read, and is not merged into row-level evidence.
- Updated dashboard documentation to explain the data-source distinctions and smoke-test summary provenance.

## Validation performed here

- `python -m py_compile` passed for the dashboard app and relevant discovery modules.
- Updated project test suite passed: 16 Python tests and 9 JavaScript node tests.
- Local derived snapshot was independently recalculated: 110 total rows, 57 Valid, 39 Incomplete, 14 Excluded, 12 aggregate groups after bounded taxonomy reconciliation.

## Not verified here

- The Streamlit app could not be launched in this execution environment because Streamlit is not installed and package installation was blocked by unavailable network/DNS access.
- Google Sheets refresh was not tested because no service-account credentials are present in the project archive.
- The 5-record row-level Evidence_Log export was not present in the project archive. Only the user's reported aggregate test counts were available, so those counts are displayed in a separate, clearly labelled summary.
- Actual browser screenshots could not be captured from the user's `localhost:8501`; that local browser session is not accessible from this environment.
