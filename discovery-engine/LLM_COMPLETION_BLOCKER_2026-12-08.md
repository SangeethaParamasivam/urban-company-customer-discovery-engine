# LLM completion attempt — status and blocker (8 December 2026)

## Outcome

The target of an individual LLM analysis for all 1,480 eligible reviews was **not
achieved** in this attempt. No new LLM record was written. The existing verified
corpus is unchanged:

| Item | Count |
|---|---|
| Eligible input reviews | 1,480 |
| Verified LLM analyses reused (unchanged) | 370 |
| — of which Valid | 105 |
| — of which Incomplete / human review | 265 |
| Newly completed LLM analyses in this attempt | 0 |
| Rule-based-only records still awaiting an LLM attempt | 1,110 |
| Duplicate Review IDs | 0 |
| Records not present in the checkpoint | 0 |

The blocker is external: OpenCode's free-model allowance for this network is
exhausted for the day, and the only other reachable model (local Ollama
`qwen2.5:3b`, CPU-only) needs roughly 9 minutes per review with the protected
prompt. Neither condition is a reason to relabel rule-based output as LLM
analysis, so nothing was manufactured.

## Follow-up (9 December 2026) — 265-record secondary review complete

The overall 1,480-record LLM objective is still blocked, but the separate
workstream covering the 265 Incomplete/human-review records is **COMPLETE**.

All 265 were reviewed against their original review text in 11 batches of 25
(15 in the last batch), using the existing 20-key schema, taxonomy and parser:

| Item | Count |
|---|---:|
| Records reviewed | 265 |
| Resolved by correction (exact quote and supported subtheme) | 94 |
| Still Incomplete with a recorded evidence reason | 171 |
| Non-exact reviewed quotes | 0 |
| Duplicate or missing register Review IDs | 0 |

Method: **AI-assisted secondary evidence review** — not independent human
research, and not a new LLM analysis. Reviewed outputs live in
`checkpoint_human_reviewed_265.jsonl`; the integrated dataset is
`checkpoint_final.jsonl` (1,480 unique IDs). The original checkpoint and the
pre-review dashboard data are preserved under
`data/audit/backup_2026-12-09_human_review/`. The dashboard now reports
**1,309 Valid / 171 Incomplete**, with reviewed records labelled
`Secondary evidence review (AI-assisted)` rather than LLM.

The 1,110 rule-based records are unchanged and still require individual LLM
analysis; this follow-up did **not** complete the 1,480 LLM target. Full detail:
`data/audit/opencode_full/HUMAN_REVIEW_265_COMPLETION_REPORT.md`.

## Evidence of the failure

A three-record pilot (existing prompt, existing 20-key contract, model
`opencode/deepseek-v4.1-flash-free`) returned no output:

```
batch=0 try=0 model=opencode/deepseek-v4.1-flash-free ok=False written=0 missing=3
FINAL llm_done=370 pending_remaining=1110
real 4m1s
```

The saved error is a `subprocess.TimeoutExpired` after 240 s — the CLI produced
no stdout at all. The provider error is recorded in the OpenCode log
(`C:\Users\Welcome\.local\share\opencode\log\opencode.log`):

```
timestamp=2026-12-08T10:54:42.403Z level=ERROR message="stream error"
providerID=opencode modelID=deepseek-v4.1-flash-free
error.error="AI_APICallError: Free usage limit reached. Free models work in
OpenCode (https://opencode.ai); subscribe to OpenCode Go to keep going"
```

In non-interactive `opencode run`, this error is not printed to stdout: the
process prints its model banner and then waits indefinitely, which is why the
runner records a timeout rather than a readable API error.

Supporting checks:

- `opencode auth list` → **0 credentials**; no provider API-key environment
  variables are set. There is no second hosted provider configured.
- The same cap applies to every free model, not one model. Tried with the same
  short prompt and a 75 s limit: `deepseek-v4.1-flash-free`, `iceman-free`,
  `hy4-flash-free`, `flint-40b-free`, `mimo-v2.6-flash-free`,
  `nemotron-3.5-lightning-free`, `tidepool-alpha-free`,
  `subq-savant-1.4-free` — all hung with no output.
- The cap is daily and keyed to the network egress IP (OpenCode's documented
  free-tier behaviour), so it cannot be reset from the client. Today's earlier
  370-record run consumed it.
- An inline one-line prompt initially answered, which confirms the binary and
  network work; the refusal appears once the daily allowance is consumed.

## Local-model fallback is not viable at corpus scale

`ollama` is running with one model, `qwen2.5:3b` (Q4_K_M), on CPU
(`size_vram: 0`, no NVIDIA GPU). Measured on one real review:

| Prompt | Prompt size | Duration | Result |
|---|---|---|---|
| Existing compact prompt | 3.2 KB | 110–151 s | valid 20-key JSON, exact quote |
| **Existing original prompt** | **30.9 KB** | **561 s** | valid 20-key JSON, exact quote |

The original prompt consumes 6,187 prompt tokens and 311 output tokens per
review at roughly 2.5 tokens/s. Projected throughput for the remaining 1,110
reviews is **~170 CPU-hours**. That is not a sustainable or honest way to claim
completion, and it would monopolise the machine.

## What was added (no protected component changed)

- `workflows/scripts/run_llm_completion.py` — resumable runner that seeds from
  the verified checkpoint, queues only records without a genuine LLM record,
  reuses `run_opencode_analysis.make_prompt` (the unchanged prompt builder) and
  the same 20-key shape check, rotates models, retries only missing IDs, and
  appends LLM-only records (never rule-based ones) to
  `data/audit/opencode_full/checkpoint_llm_complete.jsonl`.
- `scripts/verify_checkpoint_records.mjs` — record-level audit produced by the
  unchanged `parse_analysis.js`; writes
  `data/audit/opencode_full/record_level_audit.csv` (1,480 rows) and
  `record_level_audit_summary.json`.
- `data/audit/backup_2026-12-08/` — dated backup of the checkpoint and dashboard
  data taken before any attempt.

The n8n workflow, prompt, parser, taxonomy, validation rules, Sheets structure
and the 370 existing LLM records are untouched. Existing outputs and dashboard reconcile to 1,480 / 1,309 / 171 (final integrated snapshot, 9 December 2026). The 1,215 / 265 figures are the pre-secondary-review historical state.

## Exact resume commands

Re-queue the 1,110 pending records (reuses the 370 existing LLM records):

```bash
python discovery-engine/workflows/scripts/run_llm_completion.py \
  --checkpoint discovery-engine/data/audit/opencode_full/checkpoint_llm_complete.jsonl \
  --workdir discovery-engine/data/audit/opencode_full/llm_complete_batches \
  --models opencode/deepseek-v4.1-flash-free,opencode/iceman-free \
  --batch-size 5 --workers 2 --attempts 3 --timeout 900
```

Then merge the LLM-only checkpoint over the existing checkpoint, re-render and
re-verify:

```bash
node discovery-engine/scripts/verify_checkpoint_records.mjs
node discovery-engine/workflows/scripts/render_from_checkpoint.mjs \
  --checkpoint discovery-engine/data/audit/opencode_full/checkpoint.jsonl \
  --out discovery-engine/dashboard/data/public --only-completed true
python discovery-engine/scripts/build_dashboard_data.py
python discovery-engine/scripts/build_analysis_provenance.py
python discovery-engine/scripts/verify_final_outputs.py
```

## Options to unblock

1. **Wait for the daily reset** and rerun the command above. No credentials are
   needed and the prompt/contract stay unchanged.
2. **Supply an API key / OpenCode Go key** and set it with
   `opencode auth login` (or as a provider env var). The runner is
   provider-agnostic: pass the corresponding `provider/model` in `--models`.
3. **Approve an overnight local run** only after accepting the throughput
   (~170 hours) and the lower quality of a 3B model. Its output would still pass
   through the unchanged parser, so unsupported fields would be discarded and
   failing records kept Incomplete rather than promoted.

## Re-verification on the follow-up attempt

A second, single-record probe was run after the original attempt to check whether
the daily allowance had reset. It had not.

- Command: `run_llm_completion.py --limit 1 --batch-size 1 --workers 1
  --attempts 1 --timeout 300` on the one missing review, with the unchanged
  prompt and contract.
- Result: `batch=0 try=0 model=opencode/deepseek-v4.1-flash-free ok=False
  written=0 missing=1` / `FINAL llm_done=370 pending_remaining=1110`.
- The CLI again timed out with no stdout; the OpenCode log recorded the same
  provider refusal at `2026-12-08T19:24:43Z`:

```
level=ERROR message="stream error" providerID=opencode
modelID=deepseek-v4.1-flash-free
error.error="AI_APICallError: Free usage limit reached..."
```

- `opencode auth list` → **0 credentials**; no provider API-key environment
  variables are set (checked again).

The probe's batch stubs were deleted; `checkpoint_llm_complete.jsonl` remains
370 lines (the preserved seed only). Consistent with the instruction not to
retry exhausted free models, no other model was probed and no large batch was
launched.

## Verification run in this attempt

- `python -m unittest discover -s tests` → 42 tests OK (pandas 2.3.3 venv; the
  system pandas 3.x `.pyd` is blocked by an application-control policy).
- `node workflows/tests/test_workflow_nodes.js` → 88/88 passed.
- `python scripts/verify_protected_structures.py` → all protected checks PASS
  (workflow nodes/connections/credentials, prompt, Sheets schemas 25/16/7,
  1,480 source Review IDs and headers).
- `python scripts/verify_final_outputs.py` → `"failures": []`, exit 0.
