"""Audit the raw review workbook and the processed evidence snapshot.

This script is offline and deterministic. It does not call n8n, Google Sheets,
or an LLM. It reads the raw workbook, applies the same safety filters as the
workflow (earnings-call exclusion, quick-service exclusion, review-ID dedupe),
and writes four CSV audit outputs.

Usage:
    python discovery-engine/scripts/audit_raw_dataset.py
    python discovery-engine/scripts/audit_raw_dataset.py --workbook "path/to/file.xlsx"
    python discovery-engine/scripts/audit_raw_dataset.py --outdir discovery-engine/data/audit

The default path is ``discovery-engine/data/raw/Urban Company Reviews.xlsx``; the raw workbook is not included in this public project package. Use ``UC_RAW_WORKBOOK`` or ``--workbook`` to point to your local copy.
"""

from __future__ import annotations

import argparse
import os
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import pandas as pd

import discovery_rules as rules

DEFAULT_WORKBOOK = Path(__file__).resolve().parents[1] / "data" / "raw" / "Urban Company Reviews.xlsx"
DEFAULT_OUTDIR = Path(__file__).resolve().parents[1] / "data" / "audit"


def norm(value: Any) -> str:
    return rules.norm_text(value)


def require_columns(frame: pd.DataFrame, columns: list[str], sheet: str) -> None:
    missing = [name for name in columns if name not in frame.columns]
    if missing:
        raise ValueError(f"Sheet {sheet!r} is missing required columns: {missing}")


def normalize_date(value: Any) -> str:
    parsed = pd.to_datetime(value, errors="coerce")
    if pd.isna(parsed):
        return norm(value)
    return parsed.strftime("%Y-%m-%d")


def review_id_for_raw(row: pd.Series) -> str:
    extracted = rules.extract_review_id("", row.get("Review URL", ""))
    if extracted:
        return extracted
    return rules.stable_hash(
        row.get("Source", ""),
        row.get("Date", ""),
        row.get("Rating", ""),
        row.get("Title", ""),
        row.get("Review", ""),
    )


def write_csv(frame: pd.DataFrame, path: Path) -> None:
    frame.to_csv(path, index=False, encoding="utf-8-sig")


def pct(value: int, total: int) -> float:
    return round((value / total) * 100, 2) if total else 0.0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--workbook", default=os.environ.get("UC_RAW_WORKBOOK", str(DEFAULT_WORKBOOK)))
    parser.add_argument("--outdir", default=os.environ.get("UC_AUDIT_DIR", str(DEFAULT_OUTDIR)))
    args = parser.parse_args()

    workbook = Path(args.workbook)
    outdir = Path(args.outdir)
    if not workbook.exists():
        raise FileNotFoundError(
            f"Raw workbook not found: {workbook}. Set UC_RAW_WORKBOOK or pass --workbook."
        )
    outdir.mkdir(parents=True, exist_ok=True)

    xl = pd.ExcelFile(workbook)
    required_sheets = {"Raw_Reviews", "Evidence_Log", "Analysis_Results"}
    missing_sheets = sorted(required_sheets - set(xl.sheet_names))
    if missing_sheets:
        raise ValueError(f"Workbook is missing required sheets: {missing_sheets}")

    raw = pd.read_excel(xl, sheet_name="Raw_Reviews", dtype=str, keep_default_na=False)
    require_columns(raw, ["Title", "Review", "Source", "Rating", "Date", "Review URL"], "Raw_Reviews")
    raw_original_columns = list(raw.columns)
    raw = raw.copy()
    raw["RawText"] = [
        norm(f"{title} {review}") for title, review in zip(raw["Title"], raw["Review"])
    ]
    raw["SourceClean"] = raw["Source"].map(norm)
    raw["DateNorm"] = raw["Date"].map(normalize_date)
    raw["RatingNum"] = pd.to_numeric(raw["Rating"], errors="coerce")
    raw["Segment"] = [
        "Earnings call"
        if rules.is_earnings_call(source)
        else ("Quick-service" if rules.is_quick_service(text) else "Customer feedback")
        for source, text in zip(raw["SourceClean"], raw["RawText"])
    ]
    raw["ReviewID"] = raw.apply(review_id_for_raw, axis=1)
    raw["Language"] = raw["RawText"].map(rules.language_bucket)
    raw["ExactTextKey"] = (
        raw["RawText"].map(rules.norm_key)
        + "|"
        + raw["SourceClean"].map(rules.norm_key)
        + "|"
        + raw["DateNorm"]
    )

    raw_total = len(raw)
    raw_eligible = raw[raw["Segment"] == "Customer feedback"]
    raw_earnings = int((raw["Segment"] == "Earnings call").sum())
    raw_quick = int((raw["Segment"] == "Quick-service").sum())
    raw_missing_text = int((raw["RawText"].map(rules.norm_text) == "").sum())
    raw_non_ascii = int(raw["RawText"].map(lambda value: any(ord(ch) > 127 for ch in value)).sum())
    raw_non_ascii_letters = int(
        raw["RawText"].map(lambda value: any(ord(ch) > 127 and ch.isalpha() for ch in value)).sum()
    )
    raw_devanagari = int(raw["RawText"].map(lambda value: bool(rules.DEVANAGARI.search(value))).sum())
    raw_other_script = int(
        raw["RawText"].map(
            lambda value: bool(rules.OTHER_SCRIPT.search(value)) and not bool(re.search(r"[A-Za-z]", value))
        ).sum()
    )
    raw_hinglish = int(raw["RawText"].map(lambda value: len(rules.hinglish_matches(value)) >= 2).sum())

    duplicate_id_extra = int(raw["ReviewID"].duplicated().sum())
    duplicate_id_rows = int(raw["ReviewID"].duplicated(keep=False).sum())
    exact_duplicate_extra = int(raw["ExactTextKey"].duplicated().sum())
    exact_duplicate_rows = int(raw["ExactTextKey"].duplicated(keep=False).sum())
    distinct_ids = int(raw.loc[raw["ReviewID"] != "", "ReviewID"].nunique())

    raw_lengths = raw["RawText"].map(len)
    rating_counts = raw["RatingNum"].value_counts().sort_index()

    public_evidence = (
        Path(__file__).resolve().parents[1] / "dashboard" / "data" / "public" / "evidence_log.csv"
    )
    if public_evidence.exists():
        evidence = pd.read_csv(public_evidence, dtype=str, keep_default_na=False)
        evidence_source = "public_snapshot"
    else:
        evidence = pd.read_excel(xl, sheet_name="Evidence_Log", dtype=str, keep_default_na=False)
        evidence_source = "workbook_snapshot"
    require_columns(
        evidence,
        ["ReviewText", "Source", "EvidenceQuote", "Confidence", "HumanReviewFlag", "RepeatBookingImpact"],
        "Evidence_Log",
    )
    evidence = evidence.copy()
    evidence["Segment"] = [
        "Earnings call"
        if rules.is_earnings_call(source)
        else ("Quick-service" if rules.is_quick_service(text) else "Customer feedback")
        for source, text in zip(evidence["Source"], evidence["ReviewText"])
    ]
    evidence["Eligible"] = evidence["Segment"] == "Customer feedback"
    evidence["QuoteStatus"] = [
        rules.quote_status(quote, text)
        for quote, text in zip(evidence["EvidenceQuote"], evidence["ReviewText"])
    ]
    evidence["Quality"] = [
        "Excluded"
        if not eligible
        else ("Valid" if status == "verified" else "Incomplete")
        for eligible, status in zip(evidence["Eligible"], evidence["QuoteStatus"])
    ]
    evidence["DeterministicRepeat"] = evidence["ReviewText"].map(
        lambda text: rules.repeat_impact(text)["impact"]
    )
    evidence["DeterministicSeverity"] = evidence["ReviewText"].map(rules.deterministic_severity)
    evidence["Language"] = evidence["ReviewText"].map(rules.language_bucket)
    evidence["HumanReviewFlag"] = evidence["HumanReviewFlag"].map(norm)

    processed_total = len(evidence)
    eligible = evidence[evidence["Eligible"]]
    valid = evidence[evidence["Quality"] == "Valid"]
    processed_eligible = len(eligible)
    processed_excluded = int((evidence["Quality"] == "Excluded").sum())
    processed_valid = len(valid)
    processed_incomplete = int((evidence["Quality"] == "Incomplete").sum())

    analysis = pd.read_excel(xl, sheet_name="Analysis_Results", dtype=str, keep_default_na=False)
    bias = pd.read_excel(xl, sheet_name="Bias_Analysis", dtype=str, keep_default_na=False)
    test_reviews = pd.read_excel(xl, sheet_name="Test_Reviews", dtype=str, keep_default_na=False)
    n8n_data = pd.read_excel(xl, sheet_name="N8n-testdata", dtype=str, keep_default_na=False)
    analysis_mentions = pd.to_numeric(analysis.get("Mentions", pd.Series(dtype=float)), errors="coerce").sum()

    audit_rows: list[dict[str, Any]] = []

    def add(metric: str, value: Any, notes: str = "") -> None:
        audit_rows.append({"metric": metric, "value": value, "notes": notes})

    add("generated_utc", datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"))
    add("workbook_name", workbook.name)
    add("raw_sheet_rows", raw_total)
    add("raw_sheet_columns", len(raw_original_columns), ", ".join(map(str, raw_original_columns)))
    add("raw_total_records", raw_total)
    add("raw_earnings_call_records", raw_earnings, "Excluded by Source matching earnings call / investor call / transcript.")
    add("raw_quick_service_records", raw_quick, "Excluded when Title + Review matches insta help / insta maid / insta active.")
    add("raw_eligible_customer_feedback_records", len(raw_eligible))
    add("raw_eligible_share_pct", pct(len(raw_eligible), raw_total))
    add("raw_missing_review_text_records", raw_missing_text)
    add("raw_duplicate_review_ids", duplicate_id_rows, "Rows sharing an extracted review ID or fallback hash.")
    add("raw_duplicate_review_ids_extra", duplicate_id_extra, "Extra rows beyond the first in each duplicate group.")
    add("raw_distinct_review_ids", distinct_ids)
    add("raw_exact_text_date_source_repeat_rows", exact_duplicate_rows, "Rows with identical normalized Title + Review, Source and Date; usually different users and review IDs, so not auto-deduplicated.")
    add("raw_exact_text_date_source_repeat_extra", exact_duplicate_extra)
    add("raw_non_ascii_reviews", raw_non_ascii, "Any non-ASCII character, including punctuation and emoji.")
    add("raw_non_ascii_letters_reviews", raw_non_ascii_letters)
    add("raw_devanagari_reviews", raw_devanagari)
    add("raw_other_non_latin_script_reviews", raw_other_script)
    add("raw_hinglish_marker_reviews", raw_hinglish, "Heuristic: at least two distinct Hinglish markers in Latin text.")
    add("raw_mean_rating", round(float(raw["RatingNum"].mean()), 2) if raw["RatingNum"].notna().any() else "")
    for rating in range(1, 6):
        add(f"raw_{rating}_star_records", int(rating_counts.get(rating, 0)))
    add("raw_date_min", raw.loc[raw["DateNorm"] != "", "DateNorm"].min())
    add("raw_date_max", raw.loc[raw["DateNorm"] != "", "DateNorm"].max())
    add("raw_review_chars_min", int(raw_lengths.min()) if len(raw_lengths) else 0)
    add("raw_review_chars_median", round(float(raw_lengths.median()), 2) if len(raw_lengths) else 0)
    add("raw_review_chars_mean", round(float(raw_lengths.mean()), 2) if len(raw_lengths) else 0)
    add("raw_review_chars_max", int(raw_lengths.max()) if len(raw_lengths) else 0)
    add("processed_evidence_source", evidence_source, "Public redacted snapshot when available; otherwise the workbook Evidence_Log sheet.")
    add("processed_snapshot_rows", processed_total, "Includes excluded records kept for the audit trail.")
    add("processed_eligible_rows", processed_eligible)
    add("processed_excluded_rows", processed_excluded, "Earnings call or quick-service records in the snapshot.")
    add("processed_valid_rows", processed_valid, "Eligible and quote-verified records used in dashboard aggregates.")
    add("processed_incomplete_rows", processed_incomplete, "Eligible but quote unverified or missing.")
    add("processed_valid_share_of_eligible_pct", pct(processed_valid, processed_eligible))
    add("processed_quote_verified_rows", int((evidence["QuoteStatus"] == "verified").sum()))
    add("processed_quote_unverified_rows", int((evidence["QuoteStatus"] == "unverified").sum()))
    add("processed_quote_missing_rows", int((evidence["QuoteStatus"] == "missing").sum()))
    add("processed_human_review_flagged_rows", int((evidence["HumanReviewFlag"] != "").sum()))
    add("processed_confidence_high_rows", int((evidence["Confidence"].map(rules.norm_key) == "high").sum()))
    add("processed_confidence_medium_rows", int((evidence["Confidence"].map(rules.norm_key) == "medium").sum()))
    add("processed_confidence_low_rows", int((evidence["Confidence"].map(rules.norm_key) == "low").sum()))
    for impact in ["Positive", "Negative", "Mixed", "Unclear"]:
        add(
            f"processed_deterministic_{impact.lower()}_repeat_rows",
            int((eligible["DeterministicRepeat"] == impact).sum()),
            "Deterministic personal repeat signals plus explicit negative future-reliance warnings on eligible snapshot records.",
        )
    add("analysis_results_rows", len(analysis))
    add("analysis_results_mentions_sum", int(analysis_mentions) if not pd.isna(analysis_mentions) else 0, "Legacy LLM aggregate; may include records the corrected pipeline marks Incomplete.")
    add("bias_analysis_rows", len(bias))
    if not bias.empty:
        for source_column, metric_name in [
            ("TotalAnalyzedReviews", "legacy_bias_total_analyzed_reviews"),
            ("NegativeReviews", "legacy_bias_negative_reviews"),
            ("PositiveReviews", "legacy_bias_positive_reviews"),
            ("NeutralReviews", "legacy_bias_neutral_reviews"),
        ]:
            if source_column in bias.columns:
                add(metric_name, int(float(str(bias.iloc[-1][source_column]).replace(",", "").strip())), "Legacy Bias_Analysis sheet; retained to show the difference from the corrected valid-only view.")
    add("test_reviews_rows", len(test_reviews))
    add("n8n_testdata_rows", len(n8n_data))
    add("note_live_execution", "Not run", "This audit is offline; no n8n, Google Sheets, or LLM call was made.")

    audit = pd.DataFrame(audit_rows, columns=["metric", "value", "notes"])

    source_names = sorted(set(raw["SourceClean"]) | set(evidence["Source"].map(norm)))
    source_rows = []
    raw_source_counts = raw["SourceClean"].value_counts()
    processed_source_counts = evidence["Source"].map(norm).value_counts()
    valid_source_counts = valid["Source"].map(norm).value_counts()
    for source in source_names:
        source_rows.append(
            {
                "source": source,
                "raw_records": int(raw_source_counts.get(source, 0)),
                "raw_share_pct": pct(int(raw_source_counts.get(source, 0)), raw_total),
                "processed_records": int(processed_source_counts.get(source, 0)),
                "processed_share_pct": pct(int(processed_source_counts.get(source, 0)), processed_total),
                "valid_records": int(valid_source_counts.get(source, 0)),
                "valid_share_pct": pct(int(valid_source_counts.get(source, 0)), processed_valid),
            }
        )
    source_summary = pd.DataFrame(source_rows)

    language_order = ["Latin script", "Hinglish markers (heuristic)", "Devanagari", "Other non-Latin script"]
    raw_lang = raw["Language"].value_counts()
    processed_lang = evidence["Language"].value_counts()
    valid_lang = valid["Language"].value_counts()
    language_rows = []
    for bucket in language_order:
        language_rows.append(
            {
                "language_bucket": bucket,
                "raw_records": int(raw_lang.get(bucket, 0)),
                "raw_share_pct": pct(int(raw_lang.get(bucket, 0)), raw_total),
                "processed_records": int(processed_lang.get(bucket, 0)),
                "processed_share_pct": pct(int(processed_lang.get(bucket, 0)), processed_total),
                "valid_records": int(valid_lang.get(bucket, 0)),
                "valid_share_pct": pct(int(valid_lang.get(bucket, 0)), processed_valid),
            }
        )
    language_summary = pd.DataFrame(language_rows)

    quality_rows: list[dict[str, Any]] = []

    def add_quality(scope: str, category: str, metric: str, records: int, total: int, notes: str = "") -> None:
        quality_rows.append(
            {
                "scope": scope,
                "category": category,
                "metric": metric,
                "records": records,
                "share_of_scope_pct": pct(records, total),
                "notes": notes,
            }
        )

    for status in ["Valid", "Incomplete", "Excluded"]:
        add_quality("processed", "quality_status", status, int((evidence["Quality"] == status).sum()), processed_total)
    for status in ["Valid", "Incomplete"]:
        add_quality("eligible", "quality_status", status, int((eligible["Quality"] == status).sum()), processed_eligible)
    add_quality("processed", "quote_status", "verified", int((evidence["QuoteStatus"] == "verified").sum()), processed_total)
    add_quality("processed", "quote_status", "unverified", int((evidence["QuoteStatus"] == "unverified").sum()), processed_total)
    add_quality("processed", "quote_status", "missing", int((evidence["QuoteStatus"] == "missing").sum()), processed_total)
    add_quality("eligible", "quote_status", "verified", int((eligible["QuoteStatus"] == "verified").sum()), processed_eligible)
    add_quality("eligible", "quote_status", "unverified", int((eligible["QuoteStatus"] == "unverified").sum()), processed_eligible)
    add_quality("eligible", "quote_status", "missing", int((eligible["QuoteStatus"] == "missing").sum()), processed_eligible)
    for level in ["High", "Medium", "Low"]:
        add_quality("processed", "confidence", level, int((evidence["Confidence"].map(rules.norm_key) == level.lower()).sum()), processed_total)
    add_quality(
        "processed",
        "human_review_flag",
        "flagged",
        int((evidence["HumanReviewFlag"] != "").sum()),
        processed_total,
        "Any non-empty HumanReviewFlag.",
    )
    for impact in ["Positive", "Negative", "Mixed", "Unclear"]:
        add_quality(
            "eligible",
            "repeat_impact",
            impact,
            int((eligible["DeterministicRepeat"] == impact).sum()),
            processed_eligible,
            "Deterministic personal repeat signals plus explicit negative future-reliance warning detection; LLM fields are ignored.",
        )
        add_quality(
            "valid",
            "repeat_impact",
            impact,
            int((valid["DeterministicRepeat"] == impact).sum()),
            processed_valid,
            "Deterministic personal repeat signals plus explicit negative future-reliance warning detection; LLM fields are ignored.",
        )
    for severity in range(0, 5):
        add_quality(
            "eligible",
            "severity",
            str(severity),
            int((eligible["DeterministicSeverity"] == severity).sum()),
            processed_eligible,
            "Deterministic severity; LLM severity is ignored.",
        )
        add_quality(
            "valid",
            "severity",
            str(severity),
            int((valid["DeterministicSeverity"] == severity).sum()),
            processed_valid,
            "Deterministic severity; LLM severity is ignored.",
        )
    for theme, count in valid["Theme"].map(rules.normalize_theme).value_counts().items():
        add_quality("valid", "theme", theme, int(count), processed_valid)
    quality_summary = pd.DataFrame(quality_rows)

    write_csv(audit, outdir / "dataset_audit.csv")
    write_csv(source_summary, outdir / "source_summary.csv")
    write_csv(language_summary, outdir / "language_summary.csv")
    write_csv(quality_summary, outdir / "processed_quality_summary.csv")

    print(f"Wrote audit outputs to {outdir}")
    print(f"Raw: {raw_total} | earnings: {raw_earnings} | quick-service: {raw_quick} | eligible: {len(raw_eligible)}")
    print(f"Processed: {processed_total} | eligible: {processed_eligible} | valid: {processed_valid} | incomplete: {processed_incomplete}")
    print(f"Duplicate review IDs: {duplicate_id_extra} extra rows | exact text repeats: {exact_duplicate_extra} extra rows")
    print(f"Language: {raw_lang.to_dict()}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
