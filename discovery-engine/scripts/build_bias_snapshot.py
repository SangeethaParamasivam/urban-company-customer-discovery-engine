"""Regenerate the 7-column Bias_Analysis export from the final derived evidence.

Counts follow the unchanged bias_analysis.js rule: valid records only, sentiment
containing "positive"/"negative", everything else counts as neutral/mixed.
"""

from __future__ import annotations

from pathlib import Path

import pandas as pd

BASE = Path(__file__).resolve().parents[1]
DATA = BASE / "dashboard" / "data" / "public"
OUT = DATA / "bias_analysis.csv"
DASH = DATA / "dashboard_bias.csv"


def main() -> int:
    evidence = pd.read_csv(DATA / "dashboard_evidence.csv", dtype=str, keep_default_na=False)
    valid = evidence.loc[evidence["QualityStatus"] == "Valid"]
    total = len(valid)
    neg = int(valid["Sentiment"].str.lower().str.contains("negative").sum())
    pos = int(valid["Sentiment"].str.lower().str.contains("positive").sum())
    neutral = total - neg - pos
    pct = lambda n: f"{(n / total * 100):.1f}%" if total else "0.0%"
    distribution = (
        f"{total} valid analyses included: {neg} negative ({pct(neg)}%), "
        f"{pos} positive ({pct(pos)}%), {neutral} neutral or mixed/unclear ({pct(neutral)}%). "
        f"171 incomplete and 0 parse-failed analysis record(s) were excluded from these sentiment counts."
    )
    observation = (
        "Public review data is self-selected and may overrepresent customers with strong positive or "
        "negative experiences. Reviews cannot identify customers who silently did not return, and sentiment "
        "cannot establish actual 90-day repeat booking. Processing counts: 1480 records received; 0 dropped "
        "during cleaning; 0 duplicates removed; 0 quick-service records excluded; 1480 eligible records. "
        "Of these, 370 had individual LLM analyses and 1110 were classified by the documented deterministic "
        "rule-based pass. An AI-assisted secondary evidence review re-examined the 265 LLM records flagged "
        "Incomplete: 94 were resolved with corrected evidence and 171 remain Incomplete for human review. "
        "The secondary review is not a new LLM analysis. The configured LLM limit did not truncate the eligible set."
    )
    method = (
        "Audit AI classifications against original review text, verify quoted evidence, compare findings with "
        "customer survey/interview responses, and use booking data to validate actual repeat behaviour."
    )
    columns = ["TotalAnalyzedReviews", "NegativeReviews", "PositiveReviews", "NeutralReviews",
               "SentimentDistribution", "BiasObservation", "ValidationMethod"]
    frame = pd.DataFrame([{
        "TotalAnalyzedReviews": total,
        "NegativeReviews": neg,
        "PositiveReviews": pos,
        "NeutralReviews": neutral,
        "SentimentDistribution": distribution,
        "BiasObservation": observation,
        "ValidationMethod": method,
    }], columns=columns)
    frame.to_csv(OUT, index=False, encoding="utf-8-sig")

    dash = pd.read_csv(DASH, dtype=str, keep_default_na=False)
    for key, value in frame.iloc[0].items():
        if key in dash.columns:
            dash.at[0, key] = str(value)
    dash.to_csv(DASH, index=False, encoding="utf-8-sig")
    print({"total": total, "negative": neg, "positive": pos, "neutral": neutral})
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
