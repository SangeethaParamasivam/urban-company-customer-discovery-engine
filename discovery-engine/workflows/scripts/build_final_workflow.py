"""Build the Part 1 complete n8n workflow from the audited base export.

The script preserves every retained node ID, name, type, position, credential
reference, sheet mapping and connection. It replaces only the Code-node bodies,
the LLM prompt, the LLM input limit and the InstaHelp-family filter conditions.
The two disconnected Sample Reviews Set nodes are removed after verification
that they have no connections or expression references.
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
REMOVED_NODE_IDS = {
    "febeff0f-e185-4c6f-a3b6-8b18de7d3d82",
    "364c169c-38d5-4a62-8b8b-c67e514754e4",
}
EXPECTED_NODE_COUNT = 15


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
    removed = {node["name"] for node in workflow["nodes"] if node["id"] in REMOVED_NODE_IDS}
    if removed != {"Sample Reviews", "Sample Reviews1"}:
        raise SystemExit(f"Unexpected disconnected sample nodes: {sorted(removed)}")
    connected_text = json.dumps(workflow["connections"]) + json.dumps(
        [node for node in workflow["nodes"] if node["id"] not in REMOVED_NODE_IDS]
    )
    if any(node_id in connected_text for node_id in REMOVED_NODE_IDS):
        raise SystemExit("Disconnected sample nodes still referenced in connections or expressions")
    workflow["nodes"] = [node for node in workflow["nodes"] if node["id"] not in REMOVED_NODE_IDS]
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
    if len(workflow["nodes"]) != EXPECTED_NODE_COUNT:
        raise SystemExit(f"Expected {EXPECTED_NODE_COUNT} nodes, found {len(workflow['nodes'])}")
    present_ids = {node["id"] for node in workflow["nodes"]}
    if present_ids & REMOVED_NODE_IDS:
        raise SystemExit("Disconnected sample nodes were not removed")
    if workflow["connections"] != base["connections"]:
        raise SystemExit("Connections changed")

    base_nodes = {node["name"]: node for node in base["nodes"]}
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
