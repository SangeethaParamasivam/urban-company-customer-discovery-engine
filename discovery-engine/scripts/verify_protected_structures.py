"""Verify that protected structures are unchanged against audit/protected_baseline.json.

Checks the n8n workflow (15 retained node IDs/names/types/positions/credentials, all parameters except
Code-node bodies, connections, Google Sheets documents/tabs/column schemas/mappings), that only the
allowed Code node changed, and that the source review text/IDs in evidence_log.csv are unchanged.
The two disconnected Sample Reviews Set nodes are explicitly excluded from the protected baseline.

Usage: python scripts/verify_protected_structures.py        (exit code 0 = all protected items unchanged)
"""
from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path

import pandas as pd

ENGINE = Path(__file__).resolve().parents[1]
BASELINE = ENGINE.parent / "audit" / "protected_baseline.json"
WORKFLOW = ENGINE / "workflows" / "Urban Company Customer Discovery Engine FINAL - PART 1 COMPLETE.json"
EVIDENCE = ENGINE / "dashboard" / "data" / "public" / "evidence_log.csv"
ALLOWED_CODE_CHANGES = {"Parse Analysis"}  # changed deliberately in the final completion pass
REMOVED_NODE_IDS = {
    "febeff0f-e185-4c6f-a3b6-8b18de7d3d82",
    "364c169c-38d5-4a62-8b8b-c67e514754e4",
}


def _sha(text: str) -> str:
    return hashlib.sha256(text.replace("\r\n", "\n").encode()).hexdigest()


def verify() -> list[tuple[str, bool, str]]:
    base = json.loads(BASELINE.read_text(encoding="utf-8"))
    wf = json.loads(WORKFLOW.read_text(encoding="utf-8"))
    results: list[tuple[str, bool, str]] = []
    nodes = {n["id"]: n for n in wf["nodes"]}
    results.append(("Node count and IDs", set(nodes) == set(base["nodes"]), f"{len(nodes)} nodes"))
    results.append(("Disconnected sample nodes removed", not (set(nodes) & REMOVED_NODE_IDS), ""))
    for key, label in [("name", "names"), ("type", "types"), ("position", "positions"), ("credentials", "credential references")]:
        same = all(nodes[i].get(key) == b.get(key) for i, b in base["nodes"].items() if i in nodes)
        results.append((f"Node {label}", same, ""))
    changed_params = []
    changed_code = []
    for i, b in base["nodes"].items():
        n = nodes.get(i)
        if n is None:
            continue
        params = dict(n["parameters"])
        js = params.pop("jsCode", None)
        if params != b["parameters"]:
            changed_params.append(n["name"])
        if js is not None and _sha(js) != b.get("jsCodeSha256"):
            changed_code.append(n["name"])
    results.append(("Non-code node parameters (incl. Google Sheets documents, tabs, columns, mappings)", not changed_params, ", ".join(changed_params)))
    results.append(("Code-node changes limited to the allowed node(s)", set(changed_code) <= ALLOWED_CODE_CHANGES, "changed: " + (", ".join(changed_code) or "none")))
    results.append(("Connections", wf["connections"] == base["workflow"]["connections"], ""))
    others = {k: v for k, v in wf.items() if k != "nodes"}
    results.append(("Workflow-level settings, pinData, meta, version ids", others == base["workflow"], ""))
    sheets = {n["name"]: len(n["parameters"].get("columns", {}).get("schema", [])) for n in wf["nodes"] if n["type"].endswith("googleSheets")}
    results.append(("Google Sheets output schemas (25/16/7)", sheets.get("Evidence-Log") == 25 and sheets.get("Analysis_Results") == 16 and sheets.get("Bias_Analysis") == 7, json.dumps(sheets)))
    df = pd.read_csv(EVIDENCE, dtype=str, keep_default_na=False)
    digest = hashlib.sha256("\n".join(sorted(f"{i}\t{t}" for i, t in zip(df.ReviewID, df.ReviewText))).encode()).hexdigest()
    src = base["source_reviews"]
    results.append(("Source ReviewID/ReviewText (evidence_log.csv)", len(df) == src["rows"] and digest == src["sha256_of_sorted_ReviewID_ReviewText"], f"{len(df)} rows"))
    results.append(("evidence_log.csv column headers and order", list(df.columns) == src["evidence_log_columns"], ""))
    return results


if __name__ == "__main__":
    outcome = verify()
    for label, ok, note in outcome:
        print(("PASS " if ok else "FAIL ") + label + (f" [{note}]" if note else ""))
    sys.exit(0 if all(ok for _, ok, _ in outcome) else 1)
