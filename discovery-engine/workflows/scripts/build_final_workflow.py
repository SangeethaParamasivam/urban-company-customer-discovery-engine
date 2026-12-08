"""Build the Part 1 complete n8n workflow from the audited base export.

The script preserves every node ID, name, type, position, credential reference,
sheet mapping and connection. It replaces only the Code-node bodies, the LLM
prompt, the LLM input limit and the InstaHelp-family filter conditions.
"""

from __future__ import annotations

import hashlib
import json
import uuid
from pathlib import Path

WORKFLOWS = Path(__file__).resolve().parent.parent
SRC = WORKFLOWS / "src"
BASE = WORKFLOWS / "archive" / "legacy_exports" / "Urban Company Customer Discovery Engine FINAL - PLACEHOLDER FIX.json"
OUTPUT = WORKFLOWS / "Urban Company Customer Discovery Engine FINAL - PART 1 COMPLETE.json"

CODE_NODES = {
    "Clean Reviews": "clean_reviews.js",
    "Parse Analysis": "parse_analysis.js",
    "Aggregate Results": "aggregate_results.js",
    "Evidence Log": "evidence_log.js",
    "Bias Analysis": "bias_analysis.js",
}

QUICK_SERVICE_PATTERNS = [
    "instahelp",
    "insta help",
    "insta-help",
    "insta maid",
    "insta-maid",
    "insta active",
    "insta-active",
]

LLM_LIMIT = 600

# These two legacy fixture nodes are disconnected from the live workflow. They
# are deliberately omitted from the exported production workflow.
DISCONNECTED_SAMPLE_FIXTURES = {"Sample Reviews", "Sample Reviews1"}


def load_json(path: Path) -> dict:
    with path.open(encoding="utf-8") as handle:
        return json.load(handle)


def read_source(name: str) -> str:
    return (SRC / name).read_text(encoding="utf-8")


def filter_conditions() -> list[dict]:
    conditions = []
    for pattern in QUICK_SERVICE_PATTERNS:
        conditions.append({
            "id": str(uuid.uuid5(uuid.NAMESPACE_URL, "uc-quick-service-" + pattern)),
            "leftValue": "={{ $json.reviewText }}",
            "rightValue": pattern,
            "operator": {
                "type": "string",
                "operation": "notContains",
            },
        })
    return conditions


def build() -> dict:
    workflow = load_json(BASE)
    # Remove only the known legacy fixtures, and only if they are truly isolated.
    incoming = {
        destination["node"]
        for source, outputs in workflow["connections"].items()
        for output_type, branches in outputs.items()
        for branch in branches
        for destination in branch
    }
    retained_nodes = []
    for node in workflow["nodes"]:
        name = node["name"]
        if name in DISCONNECTED_SAMPLE_FIXTURES:
            if name in incoming or name in workflow["connections"]:
                raise SystemExit(f"Refusing to remove connected sample fixture: {name}")
            continue
        retained_nodes.append(node)
    workflow["nodes"] = retained_nodes
    base_nodes = {node["name"]: node for node in workflow["nodes"]}

    for node_name, source_name in CODE_NODES.items():
        node = base_nodes[node_name]
        if node["type"] != "n8n-nodes-base.code":
            raise SystemExit(f"{node_name} is not a Code node")
        node["parameters"]["jsCode"] = read_source(source_name)

    prompt = read_source("prompt.txt")
    chain = base_nodes["Basic LLM Chain"]
    chain["parameters"]["text"] = "=" + prompt

    base_nodes["Limit"]["parameters"]["maxItems"] = LLM_LIMIT
    base_nodes["Filter InstaHelp"]["parameters"]["conditions"]["conditions"] = filter_conditions()
    base_nodes["Filter InstaHelp"]["parameters"]["conditions"]["combinator"] = "and"

    workflow["name"] = "Urban Company Customer Discovery Engine FINAL - PART 1 COMPLETE"
    # Remove export-sharing metadata that can contain personal account/project IDs.
    # Node IDs, workflow logic, credentials references, and Sheets mappings remain intact.
    workflow.pop("shared", None)
    workflow.pop("sourceWorkflowId", None)
    return workflow


def validate(workflow: dict) -> None:
    base = load_json(BASE)
    base_nodes = {
        node["name"]: node for node in base["nodes"]
        if node["name"] not in DISCONNECTED_SAMPLE_FIXTURES
    }
    if len(workflow["nodes"]) != len(base_nodes):
        raise SystemExit("Node count changed after removing only the isolated sample fixtures")
    if workflow["connections"] != base["connections"]:
        raise SystemExit("Connections changed")

    workflow_nodes = {node["name"]: node for node in workflow["nodes"]}
    if set(workflow_nodes) != set(base_nodes):
        raise SystemExit("Unexpected node added or removed")

    for node in workflow["nodes"]:
        original = base_nodes[node["name"]]
        for field in ("id", "type", "position"):
            if node[field] != original[field]:
                raise SystemExit(f"{node['name']} changed {field}")
        if node.get("credentials") != original.get("credentials"):
            raise SystemExit(f"{node['name']} changed credentials")

    if workflow["nodes"] is base["nodes"]:
        raise SystemExit("Expected changed node bodies")

    out = OUTPUT
    try:
        json.dumps(workflow)
    except (TypeError, ValueError) as exc:
        raise SystemExit(f"Workflow is not JSON serialisable: {exc}") from exc
    print(f"Validation passed for {out.name}")


def main() -> None:
    workflow = build()
    validate(workflow)
    text = json.dumps(workflow, indent=2, ensure_ascii=False) + "\n"
    data = text.encode("utf-8")
    OUTPUT.write_bytes(data)
    digest = hashlib.sha256(data).hexdigest().upper()
    size = len(data)
    print(f"Wrote {OUTPUT}")
    print(f"Bytes: {size}")
    print(f"SHA-256: {digest}")
    print(f"Nodes: {len(workflow['nodes'])}; connection groups: {len(workflow['connections'])}")
    print(f"LLM limit: {LLM_LIMIT}; quick-service patterns: {len(QUICK_SERVICE_PATTERNS)}")


if __name__ == "__main__":
    main()
