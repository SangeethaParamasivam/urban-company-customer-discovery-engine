# Historical audit outputs

The CSV files in this folder were produced by `scripts/audit_raw_dataset.py` from the raw 1,611-record review workbook,
which is not included in this repository. They cannot be regenerated here.

- Raw-dataset figures (1,611 collected, 1,480 eligible, source mix, duplicates, language) are unchanged and still valid.
- The *processed-snapshot* figures in these files (for example `processed_valid_rows = 57`) were calculated **before**
  field-level evidence grounding and evidence-derived confidence were added. They are historical.

The current processed-snapshot figures are in `dashboard/data/public/dashboard_metrics.csv`, rebuilt by
`python scripts/build_dashboard_data.py`. Where the two disagree, the dashboard file is authoritative.
