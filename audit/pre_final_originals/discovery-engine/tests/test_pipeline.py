"""Offline tests for the Python rules, enrichment, and audit artifacts.

Run with:
    discovery-engine/dashboard/.venv/Scripts/python.exe -m unittest discover -s discovery-engine/tests -v
"""

from __future__ import annotations

import sys
import unittest
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
SCRIPTS = ROOT / "scripts"
PUBLIC = ROOT / "dashboard" / "data" / "public"
AUDIT = ROOT / "data" / "audit"
if str(SCRIPTS) not in sys.path:
    sys.path.insert(0, str(SCRIPTS))

import audit_raw_dataset as audit  # noqa: E402
import discovery_rules as rules  # noqa: E402
import enrichment  # noqa: E402


def metrics_lookup(frame: pd.DataFrame) -> dict[str, str]:
    return {
        str(row["metric"]): str(row["value"])
        for _, row in frame.iterrows()
        if str(row.get("metric", "")).strip()
    }


def legacy_row(**overrides: str) -> dict[str, str]:
    row = {
        "ReviewID": "r1",
        "ReviewText": "I will book again next time. The cleaning was excellent.",
        "Source": "Google Play Store",
        "Date": "2025-01-01",
        "ReviewURL": "",
        "Rating": "5",
        "Theme": "Pricing & Transparency",
        "Subtheme": "Unresolved service issue",
        "Sentiment": "Positive",
        "CustomerNeed": "reliable cleaning",
        "Expectation": "Not mentioned",
        "Trigger": "Not mentioned",
        "PainPoint": "Not mentioned",
        "Experience": "Not mentioned",
        "RepeatBookingImpact": "Positive",
        "RepeatBookingReason": "Not mentioned",
        "NonReturnSignal": "Not mentioned",
        "ReturnBehaviour": "Not mentioned",
        "Alternative": "Not mentioned",
        "UnmetNeed": "Not mentioned",
        "SegmentContext": "Not mentioned",
        "OpportunityScore": "5",
        "EvidenceQuote": "I will book again next time.",
        "Confidence": "High",
        "HumanReviewFlag": "",
    }
    row.update(overrides)
    return row


def synthetic_evidence() -> pd.DataFrame:
    return pd.DataFrame(
        [
            legacy_row(),
            legacy_row(
                ReviewID="r2",
                ReviewText=(
                    "The service failed and the issue remains unresolved after follow-up. "
                    "I will never book again."
                ),
                Subtheme="Refund not processed",
                Sentiment="Negative",
                RepeatBookingImpact="Positive",
                EvidenceQuote="This quote is not present.",
            ),
            legacy_row(
                ReviewID="r3",
                ReviewText="Insta maid cleaning was okay.",
                Subtheme="Pricing complaint",
                Sentiment="Neutral",
                RepeatBookingImpact="Unclear",
                EvidenceQuote="Insta maid cleaning was okay.",
            ),
        ]
    )


class RuleTests(unittest.TestCase):
    def test_repeat_signals_are_personal_and_conservative(self) -> None:
        self.assertEqual(rules.repeat_impact("I will book again next time.")["impact"], "Positive")
        self.assertEqual(
            rules.repeat_impact("I will never book again and will uninstall the app.")["impact"],
            "Negative",
        )
        self.assertEqual(
            rules.repeat_impact(
                "I will book again next time. But if this happens again I will stop using it."
            )["impact"],
            "Mixed",
        )
        self.assertEqual(rules.repeat_impact("The service was okay.")["impact"], "Unclear")
        self.assertEqual(rules.repeat_impact("I am fed up with complaining about the app.")["impact"], "Unclear")
        self.assertEqual(rules.repeat_impact("I need work completed in order to move in.")["impact"], "Unclear")
        self.assertEqual(rules.repeat_impact("I switched to a local provider instead.")["impact"], "Negative")
        self.assertEqual(rules.repeat_impact("I am fed up with Urban Company.")["impact"], "Unclear")
        self.assertEqual(rules.repeat_impact("I am fed up with complaining about Urban Company.")["impact"], "Unclear")
        self.assertEqual(rules.repeat_impact("6 km away I cannot come.")["impact"], "Unclear")
        urgent = rules.repeat_impact("Don't rely on Urban Company if you need a service urgently.")
        self.assertEqual(urgent["impact"], "Negative")
        self.assertIn("Don't rely on Urban Company", urgent["nonReturnSignal"])
        self.assertEqual(urgent["returnBehaviour"], "Not mentioned")


    def test_severity_does_not_treat_figurative_words_as_injury(self) -> None:
        self.assertLessEqual(rules.deterministic_severity("This is robbery, they are bleeding money."), 4)
        self.assertEqual(rules.deterministic_severity("The technician burned my skin."), 4)
        self.assertEqual(rules.deterministic_severity("I was not injured and there was no safety hazard."), 0)
        self.assertEqual(rules.deterministic_severity("There was not a safety hazard."), 0)
        self.assertEqual(rules.deterministic_severity("The service was not bad and there were no hidden charges."), 0)
        self.assertEqual(rules.deterministic_severity("The charges are hidden until checkout."), 3)
        self.assertEqual(rules.deterministic_severity("I was overcharged for the service."), 3)
        self.assertEqual(rules.deterministic_severity("They increased the price without notice."), 3)
        self.assertEqual(rules.deterministic_severity("The price has gone up again."), 0)
        self.assertEqual(rules.deterministic_severity("The price increased without notice."), 3)
        self.assertEqual(rules.deterministic_severity("The price increase was unfair and unreasonable."), 3)

        self.assertEqual(rules.deterministic_severity("The service was late."), 2)
        self.assertEqual(rules.deterministic_severity("The cleaning was okay."), 0)
        self.assertEqual(rules.deterministic_severity("I cancelled my booking because my plans changed."), 0)
        self.assertEqual(rules.deterministic_severity("They charged cancellation fees."), 3)

    def test_opportunity_unscored_without_required_dimensions(self) -> None:
        self.assertEqual([rules.deterministic_opportunity(level, "", "") for level in range(5)], [None] * 5)
        self.assertIsNone(rules.deterministic_opportunity(4, "Please add a refund option.", ""))

    def test_clean_and_ground_fields(self) -> None:
        self.assertEqual(rules.clean_field("REPLACE"), "Not mentioned")
        self.assertEqual(rules.clean_field("  "), "Not mentioned")
        self.assertEqual(rules.ground_text("unrelatedzzz", "The cleaning was great"), "Not mentioned")
        self.assertEqual(
            rules.ground_text("Great cleaning", "The cleaning was great"),
            "Great cleaning",
        )

    def test_theme_and_subtheme_aliases(self) -> None:
        self.assertEqual(rules.normalize_subtheme("Unresolved service issue"), "Unresolved Service")
        self.assertEqual(rules.normalize_subtheme("Refund not processed"), "Refund Delay")
        self.assertEqual(rules.normalize_subtheme("Price complaint"), "Price Complaint")
        self.assertEqual(rules.reconcile_theme_subtheme("Customer Support", "Booking Cancellation")[:2], ("Booking & Availability", "Booking Cancellation"))
        self.assertEqual(rules.reconcile_theme_subtheme("Customer Support", "App Malfunction")[:2], ("App & Technology", "App Malfunction"))
        self.assertEqual(rules.reconcile_theme_subtheme("Professional Quality", "Professional No-Show")[:2], ("Booking & Availability", "Professional No-Show"))
        self.assertEqual(rules.reconcile_theme_subtheme("Customer Support", "Ease of Use")[:2], ("Convenience", "Ease of Use"))
        self.assertEqual(rules.reconcile_theme_subtheme("Customer Support", "Unresolved Repair")[:2], ("Service Experience", "Unresolved Repair"))
        refrigerator_review = (
            "I booked a service appointment for my refrigerator and paid the full amount, including the additional charges requested. "
            "However, the issue remains unresolved. Although a technician had already revisited once, the problem still wasn’t fixed, "
            "and I was told there would be no further visit and that a refund wasn’t possible. When I contacted customer care for help, "
            "they refused to assist and ended the call. This is not the kind of service I expected."
        )
        self.assertEqual(
            rules.reconcile_theme_subtheme("Customer Support", "Poor Support Handling", refrigerator_review)[:2],
            ("Service Experience", "Unresolved Repair"),
        )

    def test_scope_filters_and_quote_status(self) -> None:
        self.assertTrue(rules.is_quick_service("insta maid cleaning"))
        self.assertTrue(rules.is_quick_service("InstaHelp"))
        self.assertTrue(rules.is_earnings_call("Earnings Call"))
        self.assertEqual(rules.quote_status("exact quote", "this has exact quote here"), "verified")
        self.assertEqual(rules.quote_status("absent quote", "this has exact quote here"), "unverified")
        self.assertEqual(rules.quote_status("", "this has exact quote here"), "missing")

    def test_language_bucket(self) -> None:
        self.assertEqual(rules.language_bucket("The cleaning was great."), "Latin script")
        self.assertEqual(rules.language_bucket("बहुत अच्छा"), "Devanagari")
        self.assertEqual(rules.language_bucket("bahut badhiya service yaar"), "Hinglish markers (heuristic)")


class EnrichmentTests(unittest.TestCase):
    def setUp(self) -> None:
        self.enriched = enrichment.enrich_evidence(synthetic_evidence())
        self.aggregate = enrichment.aggregate_valid(self.enriched)
        self.metrics = enrichment.build_metrics(
            self.enriched,
            self.aggregate,
            {
                "raw_total_records": "10",
                "raw_eligible_customer_feedback_records": "8",
                "raw_quick_service_records": "1",
                "raw_earnings_call_records": "1",
            },
        )

    def test_explicit_urgent_reliance_warning_is_not_verified_churn(self) -> None:
        source = pd.DataFrame([{
            "ReviewID": "urgent-1",
            "ReviewText": "Don't rely on Urban Company if you need a service urgently.",
            "Source": "Google Play Store",
            "Date": "2026-01-01",
            "Theme": "Booking & Availability",
            "Subtheme": "Professional No-Show",
            "Sentiment": "Negative",
            "EvidenceQuote": "Don't rely on Urban Company if you need a service urgently.",
            "Confidence": "High",
            "HumanReviewFlag": "",
        }])
        enriched = enrichment.enrich_evidence(source)
        self.assertEqual(enriched.loc[0, "QualityStatus"], "Valid")
        self.assertEqual(enriched.loc[0, "RepeatImpactDerived"], "Negative")
        self.assertIn("Don't rely on Urban Company", enriched.loc[0, "NonReturnSignalDerived"])
        self.assertEqual(enriched.loc[0, "ReturnBehaviourDerived"], "Not mentioned")
        self.assertTrue(pd.isna(enriched.loc[0, "OpportunityDerived"]))

    def test_quality_status_and_legacy_preservation(self) -> None:
        by_id = self.enriched.set_index("ReviewID")
        self.assertEqual(by_id.loc["r1", "QualityStatus"], "Valid")
        self.assertEqual(by_id.loc["r2", "QualityStatus"], "Incomplete")
        self.assertEqual(by_id.loc["r3", "QualityStatus"], "Excluded")
        self.assertFalse(bool(by_id.loc["r3", "Eligible"]))
        self.assertEqual(by_id.loc["r2", "RepeatBookingImpactLegacy"], "Positive")
        self.assertEqual(by_id.loc["r2", "RepeatBookingImpact"], "Negative")
        self.assertEqual(by_id.loc["r2", "Confidence"], "Low")
        self.assertIn("Incomplete", by_id.loc["r2", "HumanReviewFlag"])
        self.assertIn("Excluded", by_id.loc["r3", "HumanReviewFlag"])
        self.assertEqual(by_id.loc["r1", "Subtheme"], "Unresolved Service")
        self.assertEqual(by_id.loc["r2", "Subtheme"], "Refund Delay")

    def test_live_quality_proxy_requires_workflow_review_flag_clear(self) -> None:
        rows = pd.DataFrame([
            legacy_row(ReviewID="good", HumanReviewFlag="", Confidence="High"),
            legacy_row(ReviewID="flagged", HumanReviewFlag="Review - Incomplete", Confidence="Low"),
            legacy_row(ReviewID="low", HumanReviewFlag="", Confidence="Low"),
        ])
        enriched = enrichment.enrich_evidence(rows).set_index("ReviewID")
        self.assertEqual(enriched.loc["good", "QualityStatus"], "Valid")
        self.assertEqual(enriched.loc["flagged", "QualityStatus"], "Incomplete")
        self.assertEqual(enriched.loc["low", "QualityStatus"], "Incomplete")

    def test_aggregate_is_valid_only(self) -> None:
        self.assertEqual(len(self.aggregate), 1)
        self.assertEqual(int(self.aggregate.iloc[0]["Mentions"]), 1)
        self.assertIn("I will book again next time.", self.aggregate.iloc[0]["SampleQuotes"])
        self.assertNotIn("REPLACE", self.aggregate.iloc[0]["SampleQuotes"])
        self.assertNotIn("REPEAT:", self.aggregate.iloc[0]["SampleQuotes"])

    def test_metrics_and_bias(self) -> None:
        lookup = enrichment.metric_lookup(self.metrics)
        self.assertEqual(str(lookup["processed_snapshot_rows"]), "3")
        self.assertEqual(str(lookup["processed_eligible_rows"]), "2")
        self.assertEqual(str(lookup["processed_valid_rows"]), "1")
        self.assertEqual(str(lookup["processed_incomplete_rows"]), "1")
        self.assertEqual(str(lookup["processed_excluded_rows"]), "1")
        self.assertEqual(str(lookup["subtheme_groups"]), "1")
        bias = enrichment.build_bias(self.enriched, self.metrics)
        self.assertEqual(int(bias.iloc[0]["TotalAnalyzedReviews"]), 1)
        self.assertEqual(int(bias.iloc[0]["PositiveReviews"]), 1)
        self.assertEqual(int(bias.iloc[0]["NegativeReviews"]), 0)

    def test_sources_preserve_raw_audit_counts(self) -> None:
        audit_sources = pd.DataFrame(
            [{"source": "Google Play Store", "raw_records": "9", "raw_share_pct": "90"}]
        )
        sources = enrichment.build_sources(self.enriched, audit_sources)
        google = sources[sources["source"] == "Google Play Store"].iloc[0]
        self.assertEqual(int(google["raw_records"]), 9)
        self.assertEqual(int(google["processed_records"]), 3)
        self.assertEqual(int(google["valid_records"]), 1)


class AuditArtifactTests(unittest.TestCase):
    def test_raw_audit_artifact_counts(self) -> None:
        path = AUDIT / "dataset_audit.csv"
        self.assertTrue(path.exists(), path)
        frame = pd.read_csv(path, dtype=str, keep_default_na=False)
        values = metrics_lookup(frame)
        self.assertEqual(values["raw_total_records"], "1611")
        self.assertEqual(values["raw_eligible_customer_feedback_records"], "1480")
        self.assertEqual(values["raw_quick_service_records"], "129")
        self.assertEqual(values["raw_duplicate_review_ids_extra"], "0")
        self.assertEqual(values["raw_exact_text_date_source_repeat_extra"], "38")
        self.assertEqual(values["raw_non_ascii_letters_reviews"], "0")
        self.assertEqual(values["raw_hinglish_marker_reviews"], "8")
        self.assertEqual(values["processed_valid_rows"], "57")

    def test_audit_helpers(self) -> None:
        self.assertEqual(audit.normalize_date("2025-01-02"), "2025-01-02")
        self.assertEqual(audit.pct(1, 2), 50.0)
        row = pd.Series(
            {
                "Review URL": "https://example.com/review?reviewId=abc123",
                "Source": "Google Play Store",
                "Date": "2025-01-02",
                "Rating": "5",
                "Title": "Good",
                "Review": "Nice service",
            }
        )
        self.assertEqual(audit.review_id_for_raw(row), "abc123")


class DerivedDashboardTests(unittest.TestCase):
    def test_evidence_snapshot_counts_and_columns(self) -> None:
        path = PUBLIC / "dashboard_evidence.csv"
        self.assertTrue(path.exists(), path)
        evidence = pd.read_csv(path, dtype=str, keep_default_na=False)
        self.assertEqual(len(evidence), 110)
        self.assertEqual(int((evidence["QualityStatus"] == "Valid").sum()), 57)
        self.assertEqual(int((evidence["QualityStatus"] == "Incomplete").sum()), 39)
        self.assertEqual(int((evidence["QualityStatus"] == "Excluded").sum()), 14)
        for column in [
            "Segment",
            "Eligible",
            "QuoteStatus",
            "QualityStatus",
            "RepeatBookingImpactLegacy",
            "SeverityDerived",
            "OpportunityDerived",
            "LanguageBucket",
        ]:
            self.assertIn(column, evidence.columns)

    def test_aggregate_and_metrics_artifacts(self) -> None:
        aggregate = pd.read_csv(PUBLIC / "dashboard_analysis.csv", dtype=str, keep_default_na=False)
        self.assertEqual(len(aggregate), 12)
        self.assertNotIn("REPLACE", " ".join(aggregate["SampleQuotes"].tolist()))
        self.assertNotIn("REPEAT:", " ".join(aggregate["SampleQuotes"].tolist()))

        metrics = pd.read_csv(PUBLIC / "dashboard_metrics.csv", dtype=str, keep_default_na=False)
        values = metrics_lookup(metrics)
        self.assertEqual(values["raw_total_records"], "1611")
        self.assertEqual(values["raw_eligible_customer_feedback_records"], "1480")
        self.assertEqual(values["raw_quick_service_records"], "129")
        self.assertEqual(values["processed_snapshot_rows"], "110")
        self.assertEqual(values["processed_valid_rows"], "57")
        self.assertEqual(values["processed_incomplete_rows"], "39")
        self.assertEqual(values["processed_excluded_rows"], "14")
        self.assertEqual(values["subtheme_groups"], "12")
        self.assertEqual(values["repeat_unclear_valid_rows"], "56")
        self.assertEqual(values["repeat_negative_valid_rows"], "1")
        self.assertEqual(values["severity_4_valid_rows"], "8")
        self.assertNotIn("severity_5_valid_rows", values)


if __name__ == "__main__":
    unittest.main()
