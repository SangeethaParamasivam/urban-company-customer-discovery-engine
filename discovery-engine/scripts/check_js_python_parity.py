"""Check that the n8n Parse Analysis grounding (JS) and discovery_rules.py (Python) agree.

Runs both implementations on every analytic field of every row of dashboard/data/public/evidence_log.csv
and reports mismatches and grounded/rejected counts. Requires Node.js. Exit code 0 = no mismatches.
"""
from __future__ import annotations

import json
import subprocess
import sys
import tempfile
from pathlib import Path

import pandas as pd

ENGINE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(Path(__file__).resolve().parent))
import discovery_rules as rules  # noqa: E402
import enrichment  # noqa: E402

JS = """const fs=require('fs');
const src=fs.readFileSync(process.argv[1],'utf8');
const pre=src.slice(0,src.indexOf('const otherSubject')).replace('const originalReviews = $("Limit").all();','');
const {groundCheck}=new Function(pre+';return {groundCheck};')();
const pairs=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
console.log(JSON.stringify(pairs.map(([v,t])=>groundCheck(v,t).status)));"""


def main() -> int:
    frame = pd.read_csv(ENGINE / "dashboard" / "data" / "public" / "evidence_log.csv", dtype=str, keep_default_na=False)
    pairs = [(rules.clean_field(row[f]), row["ReviewText"]) for _, row in frame.iterrows() for f in enrichment.GROUNDED_FIELDS]
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as handle:
        json.dump(pairs, handle)
    js_out = json.loads(subprocess.check_output(["node", "-e", JS, str(ENGINE / "workflows" / "src" / "parse_analysis.js"), handle.name]))
    py_out = [rules.ground_check(v, t)[1] for v, t in pairs]
    mismatches = sum(a != b for a, b in zip(js_out, py_out))
    print(f"field checks: {len(pairs)} | mismatches: {mismatches}")
    print({k: py_out.count(k) for k in ("grounded", "rejected", "empty", "unverifiable")})
    return 0 if mismatches == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
