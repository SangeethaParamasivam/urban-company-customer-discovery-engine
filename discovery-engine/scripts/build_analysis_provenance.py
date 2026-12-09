"""Write the per-review analysis-method provenance file for the dashboard.

The OpenCode LLM runner analysed 370 reviews before its free-model quota was
exhausted. The remaining 1,110 reviews were classified by the documented
deterministic rule-based pass (discovery-engine/scripts/rule_based_analysis.mjs),
which reuses the parser's own taxonomy evidence patterns. A later AI-assisted
secondary evidence review re-examined the 265 LLM records that the parser had
flagged Incomplete; those records are labelled 'Secondary evidence review
(AI-assisted)' and are not new LLM analyses. Pass --checkpoint to read the
integrated checkpoint (default: checkpoint_final.jsonl).

This script reads the master checkpoint and writes:

    dashboard/data/public/dashboard_provenance.csv

with one row per analysed Review ID:

    ReviewID, AnalysisModel, AnalysisMethod

Nothing is inferred: the model label is copied verbatim from the checkpoint.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pandas as pd

BASE = Path(__file__).resolve().parents[1]
ROOT = BASE.parent
DEFAULT_CHECKPOINT = BASE / "data" / "audit" / "opencode_full" / "checkpoint_final.jsonl"
CHECKPOINT = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else DEFAULT_CHECKPOINT
OUT = BASE / "dashboard" / "data" / "public" / "dashboard_provenance.csv"


def method_for(model: str) -> str:
    label = (model or "").strip().lower()
    if label.startswith("rulebased"):
        return "Deterministic rule-based"
    if label.startswith("human-review"):
        return "Secondary evidence review (AI-assisted)"
    if not label:
        return "Unknown (model not recorded)"
    return "LLM (OpenCode)"


def main() -> int:
    if not CHECKPOINT.exists():
        raise FileNotFoundError(f"Checkpoint not found: {CHECKPOINT}")
    rows: dict[str, dict[str, str]] = {}
    for line in CHECKPOINT.read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        try:
            record = json.loads(line)
        except json.JSONDecodeError:
            continue
        review_id = str(record.get("reviewId") or "").strip()
        if not review_id:
            continue
        model = str(record.get("model") or "").strip()
        rows[review_id] = {
            "ReviewID": review_id,
            "AnalysisModel": model,
            "AnalysisMethod": method_for(model),
        }
    frame = pd.DataFrame(rows.values(), columns=["ReviewID", "AnalysisModel", "AnalysisMethod"])
    OUT.parent.mkdir(parents=True, exist_ok=True)
    frame.to_csv(OUT, index=False, encoding="utf-8-sig")
    counts = frame["AnalysisMethod"].value_counts().to_dict()
    print(f"Wrote {len(frame)} provenance rows to {OUT}")
    print(f"Method split: {counts}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
