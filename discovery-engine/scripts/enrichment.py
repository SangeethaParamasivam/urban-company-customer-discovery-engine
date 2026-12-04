"""Shared dashboard enrichment and aggregation helpers.

The public evidence snapshot is legacy LLM output. This module creates the
corrected, deterministic view used by the dashboard:

* excludes earnings-call and quick-service records;
* verifies evidence quotes as exact substrings;
* marks eligible records Valid or Incomplete using a conservative proxy based on the fields actually present in the 25-column Evidence_Log (verified quote, canonical theme/sentiment, non-empty subtheme, non-low confidence, and blank HumanReviewFlag);
* recomputes repeat impact, severity and opportunity with deterministic rules;
* grounds free-text fields against the original review;
* normalises theme/subtheme aliases and reconciles known taxonomy pairings;
* aggregates only Valid records and keeps at most three verified quotes.

It does not call an LLM and never invents evidence.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

import pandas as pd

import discovery_rules as rules

EVIDENCE_COLUMNS = [
    "ReviewID", "ReviewText", "Source", "Date", "ReviewURL", "Rating", "Theme",
    "Subtheme", "Sentiment", "CustomerNeed", "Expectation", "Trigger", "PainPoint",
    "Experience", "RepeatBookingImpact", "RepeatBookingReason", "NonReturnSignal",
    "ReturnBehaviour", "Alternative", "UnmetNeed", "SegmentContext",
    "OpportunityScore", "EvidenceQuote", "Confidence", "HumanReviewFlag",
]

GROUNDED_FIELDS = [
    "CustomerNeed", "Expectation", "Trigger", "PainPoint", "Experience",
    "Alternative", "UnmetNeed", "SegmentContext",
]

LEGACY_FIELDS = [
    "Theme", "Subtheme", "RepeatBookingImpact", "RepeatBookingReason",
    "NonReturnSignal", "ReturnBehaviour", "OpportunityScore", "Confidence",
    "HumanReviewFlag",
] + GROUNDED_FIELDS

AGGREGATE_COLUMNS = [
    "Theme", "Subtheme", "Mentions", "NegativeMentions", "PositiveMentions",
    "NeutralMentions", "AverageSeverity", "ThemePriorityScore", "CustomerNeeds",
    "CustomerExpectations", "PainPoints", "UnmetNeeds", "ReturnBookingSignals",
    "Alternatives", "SampleQuotes", "AverageOpportunityScore",
]


def _text(value: Any) -> str:
    return rules.norm_text(value)


def ensure_columns(frame: pd.DataFrame, columns: list[str]) -> pd.DataFrame:
    result = frame.copy()
    for column in columns:
        if column not in result.columns:
            result[column] = ""
        result[column] = result[column].fillna("").astype(str).str.strip()
    return result


def _preserve_legacy(frame: pd.DataFrame, column: str) -> None:
    legacy = f"{column}Legacy"
    if legacy not in frame.columns:
        frame[legacy] = frame[column]


def enrich_evidence(frame: pd.DataFrame) -> pd.DataFrame:
    ev = frame.copy()
    if "ReviewText" not in ev.columns:
        title = ev["Title"] if "Title" in ev.columns else ""
        review = ev["Review"] if "Review" in ev.columns else ""
        ev["ReviewText"] = (
            pd.Series(title, index=ev.index).fillna("").astype(str).str.strip()
            + " "
            + pd.Series(review, index=ev.index).fillna("").astype(str).str.strip()
        ).str.strip()
    ev = ensure_columns(ev, EVIDENCE_COLUMNS)

    for column in LEGACY_FIELDS:
        if column in ev.columns:
            _preserve_legacy(ev, column)

    ev["Segment"] = [
        "Earnings call"
        if rules.is_earnings_call(source)
        else ("Quick-service" if rules.is_quick_service(text) else "Customer feedback")
        for source, text in zip(ev["Source"], ev["ReviewText"])
    ]
    ev["Eligible"] = ev["Segment"].eq("Customer feedback")
    ev["QuoteStatus"] = [
        rules.quote_status(quote, text)
        for quote, text in zip(ev["EvidenceQuote"], ev["ReviewText"])
    ]
    ev["QuoteVerified"] = ev["QuoteStatus"].eq("verified")
    taxonomy = [
        rules.reconcile_theme_subtheme(theme, subtheme, review_text)
        for theme, subtheme, review_text in zip(ev["Theme"], ev["Subtheme"], ev["ReviewText"])
    ]
    ev["Theme"] = [item[0] for item in taxonomy]
    ev["Subtheme"] = [item[1] for item in taxonomy]
    ev["TaxonomyCorrected"] = [item[2] for item in taxonomy]
    # Evidence_Log does not contain analysisStatus/missing-key diagnostics. Use a
    # conservative proxy from the fields it actually stores; do not pretend this
    # is byte-for-byte identical to Parse Analysis validation.
    allowed_themes = {"Trust & Safety", "Booking & Availability", "Service Experience", "Pricing & Transparency", "Professional Quality", "Customer Support", "App & Technology", "Convenience", "Other"}
    allowed_sentiments = {"Positive", "Negative", "Neutral", "Mixed"}
    # Field grounding uses the original (legacy) analytic values against the review text.
    grounding = [
        rules.field_grounding_stats(
            {
                column: (ev[f"{column}Legacy"] if f"{column}Legacy" in ev.columns else ev[column]).iloc[position]
                for column in GROUNDED_FIELDS
            },
            ev["ReviewText"].iloc[position],
        )
        for position in range(len(ev))
    ]
    ev["QualityStatus"] = [
        "Excluded" if not eligible else (
            "Valid" if quote == "verified"
            and theme in allowed_themes and sentiment in allowed_sentiments
            and subtheme != "Not mentioned"
            and str(confidence).lower() in {"high", "medium"}
            and not rules.evidence_issues(stats)
            and not str(flag).strip()
            else "Incomplete"
        )
        for eligible, quote, theme, sentiment, subtheme, confidence, flag, stats in zip(
            ev["Eligible"], ev["QuoteStatus"], ev["Theme"], ev["Sentiment"], ev["Subtheme"], ev["Confidence"], ev["HumanReviewFlag"], grounding
        )
    ]

    for column in GROUNDED_FIELDS:
        source = ev[f"{column}Legacy"] if f"{column}Legacy" in ev.columns else ev[column]
        ev[column] = [
            rules.ground_text(rules.clean_field(value), text)
            for value, text in zip(source, ev["ReviewText"])
        ]

    repeat_results = [rules.repeat_impact(text) for text in ev["ReviewText"]]
    ev["RepeatImpactDerived"] = [
        result["impact"] if eligible else "Excluded"
        for result, eligible in zip(repeat_results, ev["Eligible"])
    ]
    ev["RepeatReasonDerived"] = [
        result["reason"] if eligible else "Not mentioned"
        for result, eligible in zip(repeat_results, ev["Eligible"])
    ]
    ev["NonReturnSignalDerived"] = [
        result["nonReturnSignal"] if eligible else "Not mentioned"
        for result, eligible in zip(repeat_results, ev["Eligible"])
    ]
    ev["ReturnBehaviourDerived"] = [
        result["returnBehaviour"] if eligible else "Not mentioned"
        for result, eligible in zip(repeat_results, ev["Eligible"])
    ]

    ev["SeverityDerived"] = [
        rules.deterministic_severity(text) if eligible else pd.NA
        for text, eligible in zip(ev["ReviewText"], ev["Eligible"])
    ]
    ev["OpportunityDerived"] = [
        rules.deterministic_opportunity(int(severity), text, unmet)
        if eligible and not pd.isna(severity)
        else pd.NA
        for text, unmet, severity, eligible in zip(
            ev["ReviewText"], ev["UnmetNeed"], ev["SeverityDerived"], ev["Eligible"]
        )
    ]

    ev["RepeatBookingImpact"] = ev["RepeatImpactDerived"]
    ev["RepeatBookingReason"] = ev["RepeatReasonDerived"]
    ev["NonReturnSignal"] = ev["NonReturnSignalDerived"]
    ev["ReturnBehaviour"] = ev["ReturnBehaviourDerived"]
    ev["OpportunityScore"] = ev["OpportunityDerived"]

    # Confidence is derived from validated evidence; the model's legacy label is preserved in ConfidenceLegacy only.
    ev["Confidence"] = [
        rules.derive_confidence(quality == "Valid", stats)
        for quality, stats in zip(ev["QualityStatus"], grounding)
    ]
    ev["HumanReviewFlag"] = [
        legacy
        if quality == "Valid"
        else (
            "Incomplete - " + "; ".join(
                (["evidence quote not verified"] if quote != "verified" else []) + rules.evidence_issues(stats)
                or ["failed validation checks"]
            )
            if quality == "Incomplete"
            else f"Excluded - {segment.lower()}"
        )
        for quality, segment, legacy, quote, stats in zip(
            ev["QualityStatus"], ev["Segment"], ev["HumanReviewFlagLegacy"], ev["QuoteStatus"], grounding
        )
    ]
    ev["LanguageBucket"] = ev["ReviewText"].map(rules.language_bucket)
    ev["DateParsed"] = pd.to_datetime(ev["Date"], errors="coerce")
    ev["RatingNum"] = pd.to_numeric(ev["Rating"], errors="coerce")
    ev["OpportunityNum"] = pd.to_numeric(ev["OpportunityScore"], errors="coerce")
    ev["SeverityNum"] = pd.to_numeric(ev["SeverityDerived"], errors="coerce")
    return ev


def _join_unique(values: pd.Series, max_items: int = 5) -> str:
    seen: list[str] = []
    for value in values:
        text = rules.clean_field(value)
        if not text or rules.norm_key(text) == "not mentioned":
            continue
        if text not in seen:
            seen.append(text)
        if len(seen) >= max_items:
            break
    return " | ".join(seen) if seen else "Not mentioned"


def _verified_quotes(group: pd.DataFrame, limit: int = 3) -> str:
    quotes: list[str] = []
    for quote, text in zip(group["EvidenceQuote"], group["ReviewText"]):
        if rules.quote_status(quote, text) != "verified":
            continue
        cleaned = _text(quote)
        if cleaned not in quotes:
            quotes.append(cleaned)
        if len(quotes) >= limit:
            break
    return " | ".join(quotes)


def aggregate_valid(evidence: pd.DataFrame) -> pd.DataFrame:
    valid = evidence[evidence["QualityStatus"] == "Valid"].copy()
    if valid.empty:
        return pd.DataFrame(columns=AGGREGATE_COLUMNS)

    rows: list[dict[str, Any]] = []
    for (theme, subtheme), group in valid.groupby(["Theme", "Subtheme"], sort=False):
        sentiment = group["Sentiment"].fillna("").astype(str).str.lower()
        mentions = len(group)
        average_severity = group["SeverityDerived"].dropna().mean()
        average_opportunity = group["OpportunityDerived"].dropna().mean()
        rows.append(
            {
                "Theme": theme,
                "Subtheme": subtheme,
                "Mentions": mentions,
                "NegativeMentions": int(sentiment.eq("negative").sum()),
                "PositiveMentions": int(sentiment.eq("positive").sum()),
                "NeutralMentions": int(sentiment.eq("neutral").sum()),
                "AverageSeverity": round(float(average_severity), 2)
                if not pd.isna(average_severity)
                else 0.0,
                "ThemePriorityScore": pd.NA,
                "CustomerNeeds": _join_unique(group["CustomerNeed"]),
                "CustomerExpectations": _join_unique(group["Expectation"]),
                "PainPoints": _join_unique(group["PainPoint"]),
                "UnmetNeeds": _join_unique(group["UnmetNeed"]),
                "ReturnBookingSignals": _join_unique(
                    pd.concat([group["RepeatBookingReason"], group["NonReturnSignal"]])
                ),
                "Alternatives": _join_unique(group["Alternative"]),
                "SampleQuotes": _verified_quotes(group),
                "AverageOpportunityScore": pd.NA,
            }
        )

    aggregate = pd.DataFrame(rows, columns=AGGREGATE_COLUMNS)
    return aggregate.sort_values(
        ["ThemePriorityScore", "Mentions", "Theme", "Subtheme"],
        ascending=[False, False, True, True],
    ).reset_index(drop=True)


def metric_lookup(metrics: pd.DataFrame | None) -> dict[str, Any]:
    if metrics is None or metrics.empty or "metric" not in metrics.columns:
        return {}
    return {
        str(row["metric"]): row["value"]
        for _, row in metrics.iterrows()
        if str(row.get("metric", "")).strip()
    }


def build_bias(
    evidence: pd.DataFrame,
    metrics: pd.DataFrame | None = None,
    raw_collected: Any = None,
) -> pd.DataFrame:
    valid = evidence[evidence["QualityStatus"] == "Valid"]
    sentiment = valid["Sentiment"].fillna("").astype(str).str.lower()
    total = len(valid)
    negative = int(sentiment.eq("negative").sum())
    positive = int(sentiment.eq("positive").sum())
    neutral = int(sentiment.eq("neutral").sum())
    incomplete = int((evidence["QualityStatus"] == "Incomplete").sum())
    excluded = int((evidence["QualityStatus"] == "Excluded").sum())
    lookup = metric_lookup(metrics)
    raw = raw_collected if raw_collected not in (None, "") else lookup.get("raw_total_records", "")
    legacy_total = lookup.get("legacy_bias_total_analyzed_reviews", "")
    return pd.DataFrame(
        [
            {
                "TotalAnalyzedReviews": total,
                "NegativeReviews": negative,
                "PositiveReviews": positive,
                "NeutralReviews": neutral,
                "SentimentDistribution": (
                    f"{total} valid, quote-verified eligible reviews: "
                    f"{negative} negative, {positive} positive, {neutral} neutral. "
                    f"{incomplete} eligible records are Incomplete and {excluded} are Excluded; "
                    "they are not counted in this bias view."
                ),
                "BiasObservation": (
                    "Public reviews are self-selected and overrepresent people motivated to post. "
                    "Repeat impact and severity are deterministic rule-based signals, not retention "
                    "measurements or proof of causality. The legacy Bias_Analysis sheet reported "
                    f"{legacy_total if legacy_total != '' else 'a different'} valid analyses; the corrected "
                    "valid-only view is intentionally smaller because it requires an eligible, "
                    "quote-verified record."
                ),
                "ValidationMethod": (
                    "Eligible customer feedback only; review-ID dedupe; exact quote-substring "
                    "verification; explicit personal repeat signals plus explicit negative future-reliance warnings; "
                    "deterministic 0–4 severity; opportunity unscored pending metric-impact and addressability evidence; "
                    "theme/subtheme alias normalisation."
                ),
                "IncompleteReviews": incomplete,
                "ExcludedReviews": excluded,
                "ProcessedSnapshot": len(evidence),
                "RawCollected": raw,
                "LegacyTotalAnalyzedReviews": legacy_total,
            }
        ]
    )


def build_metrics(
    evidence: pd.DataFrame,
    aggregate: pd.DataFrame,
    audit: dict[str, Any] | None = None,
) -> pd.DataFrame:
    audit = audit or {}
    valid = evidence[evidence["QualityStatus"] == "Valid"]
    eligible = evidence[evidence["Eligible"]]
    sentiment = valid["Sentiment"].fillna("").astype(str).str.lower()
    repeat = valid["RepeatBookingImpact"].fillna("").astype(str)
    severity = pd.to_numeric(valid["SeverityDerived"], errors="coerce")

    rows: list[dict[str, Any]] = []

    def add(metric: str, value: Any, category: str, notes: str = "") -> None:
        rows.append(
            {"metric": metric, "value": value, "category": category, "notes": notes}
        )

    add("generated_utc", datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "meta")
    add("raw_total_records", audit.get("raw_total_records", ""), "funnel", "Raw workbook rows collected.")
    add("raw_earnings_call_records", audit.get("raw_earnings_call_records", ""), "funnel", "Excluded investor/earnings-call records.")
    add("raw_quick_service_records", audit.get("raw_quick_service_records", ""), "funnel", "Excluded Insta Help / Insta Maid / Insta Active records.")
    add("raw_eligible_customer_feedback_records", audit.get("raw_eligible_customer_feedback_records", ""), "funnel", "Raw customer-feedback records before the processed-snapshot subset.")
    add("raw_duplicate_review_ids_extra", audit.get("raw_duplicate_review_ids_extra", 0), "funnel", "Extra rows with a repeated extracted review ID.")
    add("raw_exact_text_date_source_repeat_extra", audit.get("raw_exact_text_date_source_repeat_extra", 0), "funnel", "Exact-text repeats retained because they have distinct review IDs/users.")
    add("processed_snapshot_rows", len(evidence), "funnel", "Evidence Log snapshot rows, including excluded records.")
    add("processed_eligible_rows", len(eligible), "funnel", "Eligible customer-feedback rows in the snapshot.")
    add("processed_excluded_rows", int((evidence["QualityStatus"] == "Excluded").sum()), "funnel", "Earnings-call or quick-service rows retained in the snapshot.")
    add("processed_valid_rows", len(valid), "quality", "Eligible rows passing quote, taxonomy, sentiment, confidence, subtheme, and human-review checks.")
    add("processed_incomplete_rows", int((evidence["QualityStatus"] == "Incomplete").sum()), "quality", "Eligible rows whose evidence quote is not an exact substring or is missing.")
    add("processed_quote_verified_rows", int((evidence["QuoteStatus"] == "verified").sum()), "quality")
    add("processed_quote_unverified_rows", int((evidence["QuoteStatus"] == "unverified").sum()), "quality")
    add("processed_quote_missing_rows", int((evidence["QuoteStatus"] == "missing").sum()), "quality")
    add("processed_human_review_flagged_rows", int(evidence["HumanReviewFlag"].astype(str).str.strip().ne("").sum()), "quality")
    add("processed_negative_rows", int(sentiment.eq("negative").sum()), "quality", "Valid records only.")
    add("processed_positive_rows", int(sentiment.eq("positive").sum()), "quality", "Valid records only.")
    add("processed_neutral_rows", int(sentiment.eq("neutral").sum()), "quality", "Valid records only.")
    for impact in ["Positive", "Negative", "Mixed", "Unclear"]:
        add(
            f"repeat_{impact.lower()}_valid_rows",
            int(repeat.eq(impact).sum()),
            "repeat",
            "Deterministic personal-behaviour rule plus explicit negative future-reliance warning detection; LLM fields ignored.",
        )
    for level in range(0, 5):
        add(
            f"severity_{level}_valid_rows",
            int((severity == level).sum()),
            "severity",
            "Deterministic severity; LLM severity is ignored.",
        )
    add("subtheme_groups", len(aggregate), "coverage", "Valid-only aggregate groups after alias normalisation.")
    add("theme_groups", int(aggregate["Theme"].nunique()) if not aggregate.empty else 0, "coverage")
    add("source_count", int(evidence["Source"].replace("", pd.NA).nunique()), "coverage")
    add("language_hinglish_marker_reviews", audit.get("raw_hinglish_marker_reviews", ""), "coverage", "Heuristic: at least two distinct Hinglish markers in Latin text.")
    add("language_non_ascii_reviews", audit.get("raw_non_ascii_reviews", ""), "coverage", "Any non-ASCII character, including punctuation and emoji.")
    add("language_devanagari_reviews", audit.get("raw_devanagari_reviews", ""), "coverage")
    add("analysis_results_rows", audit.get("analysis_results_rows", ""), "legacy", "Legacy aggregate rows retained for traceability.")
    add("analysis_results_mentions_sum", audit.get("analysis_results_mentions_sum", ""), "legacy", "Legacy aggregate mentions; the corrected view counts only Valid rows.")
    add("legacy_bias_total_analyzed_reviews", audit.get("legacy_bias_total_analyzed_reviews", ""), "legacy")
    add("legacy_bias_negative_reviews", audit.get("legacy_bias_negative_reviews", ""), "legacy")
    add("legacy_bias_positive_reviews", audit.get("legacy_bias_positive_reviews", ""), "legacy")
    add("limit_configured", 600, "workflow", "n8n Limit node value in the corrected Part 1 workflow.")
    add("workflow_run_status", "Part 1 workflow built and node-tested offline; full 1,480-record run pending.", "workflow")
    add("live_execution_status", "Not executed in this environment.", "workflow")
    add("target_processed", "500+ raw collected; 1,480 eligible; full run pending.", "workflow")
    add("claim_processed", f"{len(eligible)} eligible processed / {len(valid)} valid in this {len(evidence)}-row snapshot.", "workflow")
    return pd.DataFrame(rows, columns=["metric", "value", "category", "notes"])


def build_sources(
    evidence: pd.DataFrame,
    audit_sources: pd.DataFrame | None = None,
) -> pd.DataFrame:
    processed_counts = evidence["Source"].replace("", "Unknown").value_counts()
    eligible_counts = evidence.loc[evidence["Eligible"], "Source"].replace("", "Unknown").value_counts()
    valid_counts = evidence.loc[evidence["QualityStatus"] == "Valid", "Source"].replace("", "Unknown").value_counts()

    audit_lookup: dict[str, dict[str, Any]] = {}
    if audit_sources is not None and not audit_sources.empty and "source" in audit_sources.columns:
        audit_lookup = {
            str(row["source"]): row.to_dict() for _, row in audit_sources.iterrows()
        }

    sources = sorted(set(processed_counts.index) | set(audit_lookup))
    rows: list[dict[str, Any]] = []
    for source in sources:
        audit_row = audit_lookup.get(source, {})
        raw = int(audit_row.get("raw_records", 0) or 0)
        raw_share = float(audit_row.get("raw_share_pct", 0) or 0)
        processed = int(processed_counts.get(source, 0))
        eligible = int(eligible_counts.get(source, 0))
        valid = int(valid_counts.get(source, 0))
        rows.append(
            {
                "source": source,
                "raw_records": raw,
                "raw_share_pct": round(raw_share, 2),
                "processed_records": processed,
                "processed_share_pct": round(
                    (processed / len(evidence)) * 100, 2
                )
                if len(evidence)
                else 0.0,
                "eligible_records": eligible,
                "eligible_share_pct": round(
                    (eligible / len(evidence[evidence["Eligible"]])) * 100, 2
                )
                if evidence["Eligible"].any()
                else 0.0,
                "valid_records": valid,
                "valid_share_pct": round(
                    (valid / len(evidence[evidence["QualityStatus"] == "Valid"])) * 100, 2
                )
                if (evidence["QualityStatus"] == "Valid").any()
                else 0.0,
            }
        )
    return pd.DataFrame(rows).sort_values(
        ["raw_records", "processed_records", "source"],
        ascending=[False, False, True],
    ).reset_index(drop=True)
