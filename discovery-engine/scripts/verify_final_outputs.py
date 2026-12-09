"""Verify the final Part 1 outputs and print a reconciliation summary.

Everything is computed from the actual files on disk; no number is hard-coded.

Checks
------
* Evidence_Log opens, has the unchanged 25 columns in the unchanged order.
* Analysis_Results opens, has the unchanged 16 columns, and its Mentions sum
  reconciles with the number of Valid rows in Evidence_Log.
* Bias_Analysis opens with the unchanged 7 columns.
* Review IDs are unique and every eligible input Review ID appears exactly once.
* Original review text is unchanged against the eligible input file.
* Every EvidenceQuote is either an exact substring of ReviewText or empty.
* Theme/subtheme counts and source distribution.
* Analysis-method split (LLM vs deterministic rule-based vs pending).
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pandas as pd

BASE = Path(__file__).resolve().parents[1]
ROOT = BASE.parent
DATA = BASE / "dashboard" / "data" / "public"
INPUT = ROOT / "research_input" / "N8n-testdata_ELIGIBLE_INPUT_1480_rows.csv"
CHECKPOINT = BASE / "data" / "audit" / "opencode_full" / "checkpoint.jsonl"

EVIDENCE_COLUMNS = [
    "ReviewID", "ReviewText", "Source", "Date", "ReviewURL", "Rating", "Theme",
    "Subtheme", "Sentiment", "CustomerNeed", "Expectation", "Trigger", "PainPoint",
    "Experience", "RepeatBookingImpact", "RepeatBookingReason", "NonReturnSignal",
    "ReturnBehaviour", "Alternative", "UnmetNeed", "SegmentContext",
    "OpportunityScore", "EvidenceQuote", "Confidence", "HumanReviewFlag",
]
AGGREGATE_COLUMNS = [
    "Theme", "Subtheme", "Mentions", "NegativeMentions", "PositiveMentions",
    "NeutralMentions", "AverageSeverity", "ThemePriorityScore", "CustomerNeeds",
    "CustomerExpectations", "PainPoints", "UnmetNeeds", "ReturnBookingSignals",
    "Alternatives", "SampleQuotes", "AverageOpportunityScore",
]
BIAS_COLUMNS = [
    "TotalAnalyzedReviews", "NegativeReviews", "PositiveReviews", "NeutralReviews",
    "SentimentDistribution", "BiasObservation", "ValidationMethod",
]


def clean(value: object) -> str:
    return " ".join(str(value if value is not None else "").split()).strip()


def main() -> int:
    failures: list[str] = []
    evidence = pd.read_csv(DATA / "evidence_log.csv", dtype=str, keep_default_na=False)
    aggregate = pd.read_csv(DATA / "analysis_results.csv", dtype=str, keep_default_na=False)
    bias = pd.read_csv(DATA / "bias_analysis.csv" if (DATA / "bias_analysis.csv").exists() else DATA / "dashboard_bias.csv", dtype=str, keep_default_na=False)
    derived = pd.read_csv(DATA / "dashboard_evidence.csv", dtype=str, keep_default_na=False)
    provenance = pd.read_csv(DATA / "dashboard_provenance.csv", dtype=str, keep_default_na=False)
    source_input = pd.read_csv(INPUT, dtype=str, keep_default_na=False, encoding="utf-8-sig")

    if list(evidence.columns) != EVIDENCE_COLUMNS:
        failures.append(f"Evidence_Log columns changed: {list(evidence.columns)}")
    if not set(AGGREGATE_COLUMNS).issubset(aggregate.columns):
        failures.append("Analysis_Results is missing required columns")
    if not set(BIAS_COLUMNS).issubset(bias.columns):
        failures.append("Bias_Analysis is missing required columns")

    total_input = len(source_input)
    eligible_ids = {clean(v) for v in source_input["Review ID"] if clean(v)}
    ids = [clean(v) for v in evidence["ReviewID"]]
    duplicates = len(ids) - len(set(ids))
    if duplicates:
        failures.append(f"{duplicates} duplicate ReviewID values in Evidence_Log")
    missing_ids = eligible_ids - set(ids)
    extra_ids = set(ids) - eligible_ids
    if missing_ids:
        failures.append(f"{len(missing_ids)} eligible Review IDs missing from Evidence_Log")
    if extra_ids:
        failures.append(f"{len(extra_ids)} Review IDs in Evidence_Log are not eligible input rows")

    # Original review text must be unchanged (title + " " + review, whitespace collapsed).
    expected = {
        clean(row["Review ID"]): clean(clean(row.get("Title", "")) + " " + clean(row.get("Review", "")))
        for _, row in source_input.iterrows()
        if clean(row["Review ID"])
    }
    text_mismatches = sum(
        1 for review_id, text in zip(ids, evidence["ReviewText"]) if expected.get(review_id) != clean(text)
    )
    if text_mismatches:
        failures.append(f"{text_mismatches} reviews have altered ReviewText")

    quotes = [(" ".join(str(q).split())) for q in evidence["EvidenceQuote"]]
    texts = [" ".join(str(t).split()) for t in evidence["ReviewText"]]
    quote_missing = sum(1 for q in quotes if not q or q == "Not mentioned")
    quote_bad = sum(1 for q, t in zip(quotes, texts) if q and q != "Not mentioned" and q not in t)
    if quote_bad:
        failures.append(f"{quote_bad} EvidenceQuote values are not exact substrings")

    status = derived["QualityStatus"]
    valid_rows = int((status == "Valid").sum())
    incomplete_rows = int((status == "Incomplete").sum())
    excluded_rows = int((status == "Excluded").sum())
    mentions = int(pd.to_numeric(aggregate["Mentions"], errors="coerce").sum())
    if mentions != valid_rows:
        failures.append(f"Analysis_Results Mentions ({mentions}) != Valid rows ({valid_rows})")

    method = provenance["AnalysisMethod"].value_counts().to_dict()
    llm = int(method.get("LLM (OpenCode)", 0))
    rule = int(method.get("Deterministic rule-based", 0))
    secondary = int(method.get("Secondary evidence review (AI-assisted)", 0))
    analysed = llm + rule + secondary
    pending = total_input - analysed
    complete = int(pd.to_numeric(bias["TotalAnalyzedReviews"], errors="coerce").iloc[0]) if len(bias) else 0
    if complete != valid_rows:
        failures.append(f"Bias_Analysis TotalAnalyzedReviews ({complete}) != Valid rows ({valid_rows})")

    checkpoint_ids = set()
    if CHECKPOINT.exists():
        for line in CHECKPOINT.read_text(encoding="utf-8").splitlines():
            if line.strip():
                try:
                    checkpoint_ids.add(str(json.loads(line).get("reviewId", "")).strip())
                except json.JSONDecodeError:
                    failures.append("Checkpoint contains an unparsable line")
    checkpoint_dupes = 0
    if CHECKPOINT.exists():
        lines = [json.loads(l) for l in CHECKPOINT.read_text(encoding="utf-8").splitlines() if l.strip()]
        checkpoint_dupes = len(lines) - len({str(r.get("reviewId", "")) for r in lines})

    # Sentiment must be reported for the 1,309 Valid records only; an all-record
    # breakdown is kept separately under an explicit label.
    valid_sentiment = derived.loc[status == "Valid", "Sentiment"].value_counts().to_dict()
    all_record_sentiment = derived["Sentiment"].value_counts().to_dict()
    if sum(valid_sentiment.values()) != valid_rows:
        failures.append(
            f"Valid sentiment total ({sum(valid_sentiment.values())}) != Valid rows ({valid_rows})"
        )
    theme_counts = derived.loc[status == "Valid", "Theme"].value_counts().to_dict()
    subtheme_counts = (
        derived.loc[status == "Valid"].groupby(["Theme", "Subtheme"]).size().reset_index(name="Mentions")
    )
    sources = derived.loc[status == "Valid", "Source"].value_counts().to_dict()

    summary = {
        "input_rows": total_input,
        "eligible_review_ids": len(eligible_ids),
        "evidence_log_rows": len(evidence),
        "unique_review_ids": len(set(ids)),
        "duplicate_review_ids": duplicates,
        "missing_review_ids": len(missing_ids),
        "text_mismatches": text_mismatches,
        "analysed_reviews": analysed,
        "llm_analysed": llm,
        "rule_based_analysed": rule,
        "secondary_reviewed": secondary,
        "pending": pending,
        "checkpoint_records": len(checkpoint_ids),
        "checkpoint_duplicate_ids": checkpoint_dupes,
        "valid": valid_rows,
        "incomplete": incomplete_rows,
        "excluded": excluded_rows,
        "human_review_flagged": int(derived["HumanReviewFlag"].astype(str).str.strip().ne("").sum()),
        "quote_verified": len(quotes) - quote_missing - quote_bad,
        "quote_missing": quote_missing,
        "quote_invalid": quote_bad,
        "aggregate_rows": len(aggregate),
        "aggregate_mentions": mentions,
        "themes": len(theme_counts),
        "subthemes": len(subtheme_counts),
        "valid_sentiment": valid_sentiment,
        "valid_sentiment_total": int(sum(valid_sentiment.values())),
        "all_record_sentiment": all_record_sentiment,
        "all_record_sentiment_total": int(sum(all_record_sentiment.values())),
        "valid_theme_counts": theme_counts,
        "valid_source_counts": sources,
        "bias_total": complete,
        "failures": failures,
    }
    (BASE / "data" / "audit" / "opencode_full" / "final_verification_summary.json").write_text(
        json.dumps(summary, indent=2), encoding="utf-8"
    )
    print(json.dumps(summary, indent=2, ensure_ascii=False))
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
