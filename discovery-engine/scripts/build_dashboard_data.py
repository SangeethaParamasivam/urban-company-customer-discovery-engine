"""Build the derived dashboard CSVs from the public evidence snapshot.

Inputs:
    dashboard/data/public/evidence_log.csv
    data/audit/dataset_audit.csv
    data/audit/source_summary.csv

Outputs (written next to the evidence snapshot by default):
    dashboard_evidence.csv
    dashboard_analysis.csv
    dashboard_bias.csv
    dashboard_metrics.csv
    dashboard_sources.csv

The script never overwrites the original evidence or legacy aggregate files.
Use ``--data-dir`` or ``UC_DATA_DIR`` to redirect outputs.
"""

from __future__ import annotations

import argparse
import os
from pathlib import Path
from typing import Any

import pandas as pd

import discovery_rules as rules
from enrichment import aggregate_valid, build_bias, build_metrics, build_sources, enrich_evidence

BASE = Path(__file__).resolve().parents[1]
DEFAULT_DATA_DIR = BASE / "dashboard" / "data" / "public"
DEFAULT_AUDIT_DIR = BASE / "data" / "audit"


def read_csv(path: Path, **kwargs: Any) -> pd.DataFrame | None:
    if not path.exists():
        return None
    return pd.read_csv(path, **kwargs)


def write_csv(frame: pd.DataFrame, path: Path) -> None:
    frame.to_csv(path, index=False, encoding="utf-8-sig")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir", default=os.environ.get("UC_DATA_DIR", str(DEFAULT_DATA_DIR)))
    parser.add_argument("--audit-dir", default=os.environ.get("UC_AUDIT_DIR", str(DEFAULT_AUDIT_DIR)))
    args = parser.parse_args()

    data_dir = Path(args.data_dir)
    audit_dir = Path(args.audit_dir)
    evidence_path = data_dir / "evidence_log.csv"
    if not evidence_path.exists():
        raise FileNotFoundError(
            f"Evidence snapshot not found: {evidence_path}. Set UC_DATA_DIR or pass --data-dir."
        )

    evidence = pd.read_csv(evidence_path, dtype=str, keep_default_na=False)
    enriched = enrich_evidence(evidence)

    audit_frame = read_csv(audit_dir / "dataset_audit.csv", dtype=str, keep_default_na=False)
    audit: dict[str, Any] = {}
    if audit_frame is not None and {"metric", "value"}.issubset(audit_frame.columns):
        audit = {
            str(row["metric"]): row["value"]
            for _, row in audit_frame.iterrows()
            if str(row.get("metric", "")).strip()
        }
    audit_sources = read_csv(audit_dir / "source_summary.csv")

    aggregate = aggregate_valid(enriched)
    metrics = build_metrics(enriched, aggregate, audit)
    bias = build_bias(enriched, metrics, raw_collected=audit.get("raw_total_records", ""))
    sources = build_sources(enriched, audit_sources)

    data_dir.mkdir(parents=True, exist_ok=True)
    write_csv(enriched, data_dir / "dashboard_evidence.csv")
    write_csv(aggregate, data_dir / "dashboard_analysis.csv")
    write_csv(bias, data_dir / "dashboard_bias.csv")
    write_csv(metrics, data_dir / "dashboard_metrics.csv")
    write_csv(sources, data_dir / "dashboard_sources.csv")

    valid = enriched[enriched["QualityStatus"] == "Valid"]
    repeat = valid["RepeatBookingImpact"].value_counts().to_dict()
    print(f"Wrote derived dashboard data to {data_dir}")
    print(
        f"Evidence: {len(enriched)} processed | "
        f"{int(enriched['Eligible'].sum())} eligible | "
        f"{len(valid)} valid | "
        f"{int((enriched['QualityStatus'] == 'Incomplete').sum())} incomplete | "
        f"{int((enriched['QualityStatus'] == 'Excluded').sum())} excluded"
    )
    print(f"Aggregate groups: {len(aggregate)} | repeat (valid): {repeat}")
    print(
        "Raw audit: "
        f"{audit.get('raw_total_records', 'not available')} collected | "
        f"{audit.get('raw_eligible_customer_feedback_records', 'not available')} eligible | "
        f"quick-service {audit.get('raw_quick_service_records', 'not available')} | "
        f"earnings {audit.get('raw_earnings_call_records', 'not available')}"
    )
    print(f"Quote status: {enriched['QuoteStatus'].value_counts().to_dict()}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
