"""Verify that protected structures are unchanged against audit/protected_baseline.json.

Checks the n8n workflow (15 operational node IDs/names/types/positions/credentials, all parameters except
Code-node bodies, connections, Google Sheets documents/tabs/column schemas/mappings), that only the
allowed Code node changed, and that the source review text/IDs in evidence_log.csv are unchanged.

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
ALLOWED_CODE_CHANGES = {"Parse Analysis"}  # deterministic validation logic
ALLOWED_PROMPT_CHANGE = "Basic LLM Chain"  # evidence/classification instructions are maintained in src/prompt.txt


def _sha(text: str) -> str:
    return hashlib.sha256(text.replace("\r\n", "\n").encode()).hexdigest()


def verify() -> list[tuple[str, bool, str]]:
    base = json.loads(BASELINE.read_text(encoding="utf-8"))
    wf = json.loads(WORKFLOW.read_text(encoding="utf-8"))
    results: list[tuple[str, bool, str]] = []
    nodes = {n["id"]: n for n in wf["nodes"]}
    results.append(("Node count and IDs", set(nodes) == set(base["nodes"]), f"{len(nodes)} nodes"))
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
        if n["name"] == ALLOWED_PROMPT_CHANGE:
            params.pop("text", None)
            baseline_params = dict(b["parameters"])
            baseline_params.pop("text", None)
        else:
            baseline_params = b["parameters"]
        if params != baseline_params:
            changed_params.append(n["name"])
        if js is not None and _sha(js) != b.get("jsCodeSha256"):
            changed_code.append(n["name"])
    results.append(("Non-code node parameters (except maintained LLM prompt text; Sheets documents/tabs/columns/mappings protected)", not changed_params, ", ".join(changed_params)))
    results.append(("LLM prompt matches maintained prompt.txt", nodes.get(next((i for i,b in base["nodes"].items() if b["name"] == ALLOWED_PROMPT_CHANGE), ""), {}).get("parameters", {}).get("text") == "=" + (ENGINE / "workflows" / "src" / "prompt.txt").read_text(encoding="utf-8"), ""))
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
