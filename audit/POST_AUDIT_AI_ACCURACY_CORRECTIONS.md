# Post-Audit AI Accuracy Corrections

Date: 2026-12-04

## Changes applied

1. Removed the deterministic sentiment contradiction blocker from `parse_analysis.js`.
   - Sentiment remains an LLM interpretation grounded by the prompt.
   - The parser no longer marks a record Incomplete merely because a positive keyword appears in a negative or mixed sentence.
   - The limitation is documented in `discovery-engine/METHOD_AND_LIMITATIONS.md`.
2. Expanded `Professional No-Show` evidence phrases to include:
   - "did not even turn up"
   - "never shows up"
   - "keeps promising to visit"
   - Existing no-show/arrival phrases remain supported.
3. Tightened `Late Arrival` evidence so generic "wait" wording alone is insufficient.
4. Tightened `App Malfunction` evidence so a generic mention of the app is insufficient; an actual malfunction/failure phrase is required.
5. Restored the shared `makeLlm` test fixture to its original Service Experience / Unresolved Repair baseline. Generic-review cases now set their own explicit fixture values.
6. Updated dashboard documentation to distinguish the five theme groups in the dashboard snapshot from the six categories in the separate analysis results export, and clarified the taxonomy move to Service Experience.
7. Updated the embedded n8n Parse Analysis code to match `src/parse_analysis.js`.

## Verification performed

- JavaScript workflow-node tests: **38 passed**.
- Python tests: **33 passed**.
- Protected-structure verifier: **passed**.
- Verified the workflow still has 17 nodes and unchanged IDs, names, types, positions, connections, credentials references, workflow settings, and Google Sheets mappings/schemas.
- Verified Google Sheets output schemas remain 25 / 16 / 7 columns.
- Verified the 110-row source evidence snapshot and its headers remain unchanged.

## Limitations

- No live n8n execution was performed.
- No Google Sheets read/write test was performed.
- No live LLM inference was performed.
- The 110-record parser replay described in the independent audit was not repeated for this correction pass. Therefore no new Valid/Incomplete/Excluded counts are claimed.
- Sentiment is not independently proven by a deterministic parser check; it remains a model-generated qualitative label and should be reviewed against source text in human QA.


## Superseded by final 2026-12-04 package pass

The final package pass added the 50-case draft benchmark, strengthened and synchronized the LLM prompt, corrected the workflow builder to omit only the two disconnected sample fixtures, and reran 37 Python / 45 JavaScript tests. See root `TEST_REPORT.md` and `discovery-engine/AI_EVIDENCE_LOG.md` for current results. The older 38-JS / 33-Python counts above are historical and are not the final test counts.
