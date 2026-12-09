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
        self.assertEqual(rules.deterministic_severity("They increased the price by almost 1500 when renewing the same plan."), 3)
        self.assertEqual(rules.deterministic_severity("They increased the price after the first booking from 100 to 200."), 3)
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
        self.assertEqual(rules.reconcile_theme_subtheme("Professional Quality", "Poor Work Quality")[:2], ("Service Experience", "Poor Work Quality"))
        self.assertEqual(rules.reconcile_theme_subtheme("Professional Quality", "Incomplete Work")[:2], ("Service Experience", "Incomplete Work"))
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
        self.assertEqual(values["processed_valid_rows"], "57")  # historical audit output; see data/audit/LEGACY_README.md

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
        self.assertEqual(len(evidence), 1480)
        self.assertEqual(int((evidence["QualityStatus"] == "Valid").sum()), 1309)
        self.assertEqual(int((evidence["QualityStatus"] == "Incomplete").sum()), 171)
        self.assertEqual(int((evidence["QualityStatus"] == "Excluded").sum()), 0)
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
        self.assertEqual(len(aggregate), 27)
        self.assertNotIn("REPLACE", " ".join(aggregate["SampleQuotes"].tolist()))
        self.assertNotIn("REPEAT:", " ".join(aggregate["SampleQuotes"].tolist()))

        metrics = pd.read_csv(PUBLIC / "dashboard_metrics.csv", dtype=str, keep_default_na=False)
        values = metrics_lookup(metrics)
        self.assertEqual(values["raw_total_records"], "1611")
        self.assertEqual(values["raw_eligible_customer_feedback_records"], "1480")
        self.assertEqual(values["raw_quick_service_records"], "129")
        self.assertEqual(values["processed_snapshot_rows"], "1480")
        self.assertEqual(values["processed_valid_rows"], "1309")
        self.assertEqual(values["processed_incomplete_rows"], "171")
        self.assertEqual(values["processed_excluded_rows"], "0")
        self.assertEqual(values["subtheme_groups"], "27")
        self.assertEqual(values["repeat_unclear_valid_rows"], "1301")
        self.assertEqual(values["repeat_negative_valid_rows"], "3")
        severity_total = sum(int(values[f"severity_{level}_valid_rows"]) for level in range(5))
        self.assertEqual(severity_total, int(values["processed_valid_rows"]))
        self.assertNotIn("severity_5_valid_rows", values)


def snapshot_review(prefix: str) -> pd.Series:
    frame = pd.read_csv(PUBLIC / "evidence_log.csv", dtype=str, keep_default_na=False)
    return frame[frame["ReviewID"].str.startswith(prefix)].iloc[0]


class EvidenceGroundingTests(unittest.TestCase):
    """Field-level grounding, derived confidence and consistency, using real snapshot reviews."""

    def test_one_shared_word_is_not_evidence(self) -> None:
        review = "The cleaner arrived late and skipped the bathroom."
        self.assertEqual(rules.ground_check("Cleaner demanded extra money and refused the refund", review)[1], "rejected")
        self.assertEqual(rules.ground_text("Young office-goers", review), "Not mentioned")

    def test_paraphrase_is_accepted_when_semantically_supported(self) -> None:
        review = snapshot_review("0e2f8bf4")["ReviewText"]
        self.assertEqual(rules.ground_check("On-time service delivery", review)[1], "grounded")
        self.assertEqual(rules.ground_check("Assigned help arrives as scheduled", review)[1], "grounded")
        self.assertEqual(rules.ground_check("No option to call helpline, kept on hold for 10 minutes",
                                            "no option to call any helpline number. they keep you on hold for 10mins")[1], "grounded")

    def test_numbers_must_come_from_the_review(self) -> None:
        self.assertEqual(rules.ground_check("Charged Rs 500 extra", "They charged me Rs 300 extra.")[1], "rejected")
        self.assertEqual(rules.ground_check("Charged Rs 300 extra", "They charged me Rs 300 extra.")[1], "grounded")

    def test_confidence_is_derived_not_trusted(self) -> None:
        self.assertEqual(rules.derive_confidence(False, {"grounded": 5, "rejected": [], "unverifiable": []}), "Low")
        self.assertEqual(rules.derive_confidence(True, {"grounded": 1, "rejected": [], "unverifiable": []}), "Medium")
        self.assertEqual(rules.derive_confidence(True, {"grounded": 3, "rejected": ["Trigger"], "unverifiable": []}), "Medium")
        self.assertEqual(rules.derive_confidence(True, {"grounded": 3, "rejected": [], "unverifiable": []}), "High")
        row = snapshot_review("0e2f8bf4")
        enriched = enrichment.enrich_evidence(pd.DataFrame([{**row.to_dict(), "Confidence": "High", "HumanReviewFlag": ""}]))
        self.assertEqual(enriched.loc[0, "QualityStatus"], "Valid" if enriched.loc[0, "Confidence"] != "Low" else "Incomplete")

    def test_real_resurfaces_review_is_unresolved_repair_severity_4(self) -> None:
        row = snapshot_review("477d602f")
        theme, subtheme, _ = rules.reconcile_theme_subtheme(row["Theme"], row["Subtheme"], row["ReviewText"])
        self.assertEqual((theme, subtheme), ("Service Experience", "Unresolved Repair"))
        self.assertEqual(rules.deterministic_severity(row["ReviewText"]), 4)

    def test_real_no_show_review(self) -> None:
        row = snapshot_review("0e2f8bf4")
        theme, subtheme, _ = rules.reconcile_theme_subtheme("Professional Quality", "Professional No-Show", row["ReviewText"])
        self.assertEqual((theme, subtheme), ("Booking & Availability", "Professional No-Show"))
        self.assertEqual(rules.deterministic_severity(row["ReviewText"]), 4)

    def test_self_reported_repeat_is_never_labelled_actual(self) -> None:
        result = rules.repeat_impact("I booked Urban Company again last month.")
        self.assertEqual(result["impact"], "Positive")
        self.assertTrue(result["returnBehaviour"].startswith("Customer-reported past:"))
        self.assertNotIn("Actual", result["returnBehaviour"])

    def test_generic_dissatisfaction_is_not_a_non_return_signal(self) -> None:
        self.assertEqual(rules.repeat_impact("I am fed up with complaining about this app.")["impact"], "Unclear")
        self.assertEqual(rules.repeat_impact("6 km away I cannot come")["impact"], "Unclear")


class SnapshotReconciliationTests(unittest.TestCase):
    """Dashboard datasets must reconcile with each other."""

    @classmethod
    def setUpClass(cls) -> None:
        cls.evidence = pd.read_csv(PUBLIC / "dashboard_evidence.csv", dtype=str, keep_default_na=False)
        cls.analysis = pd.read_csv(PUBLIC / "dashboard_analysis.csv", dtype=str, keep_default_na=False)
        cls.metrics = metrics_lookup(pd.read_csv(PUBLIC / "dashboard_metrics.csv", dtype=str, keep_default_na=False))
        cls.bias = pd.read_csv(PUBLIC / "dashboard_bias.csv", dtype=str, keep_default_na=False)

    def test_status_partition_is_complete(self) -> None:
        counts = self.evidence["QualityStatus"].value_counts().to_dict()
        self.assertEqual(sum(counts.values()), len(self.evidence))
        # Every row must carry one of the three statuses. A status may legitimately
        # be empty for a dataset with no excluded segments, so only membership is asserted.
        self.assertTrue(set(counts).issubset({"Valid", "Incomplete", "Excluded"}))
        for status, key in [("Valid", "processed_valid_rows"), ("Incomplete", "processed_incomplete_rows"), ("Excluded", "processed_excluded_rows")]:
            self.assertEqual(str(counts.get(status, 0)), self.metrics[key])

    def test_aggregate_mentions_equal_valid_rows(self) -> None:
        self.assertEqual(int(self.analysis["Mentions"].astype(int).sum()), int((self.evidence["QualityStatus"] == "Valid").sum()))

    def test_bias_denominator_is_valid_rows_only(self) -> None:
        valid = int((self.evidence["QualityStatus"] == "Valid").sum())
        total_col = [c for c in self.bias.columns if "Total" in c][0]
        self.assertEqual(int(self.bias.iloc[0][total_col]), valid)

    def test_confidence_matches_status_and_opportunity_is_unscored(self) -> None:
        valid = self.evidence[self.evidence["QualityStatus"] == "Valid"]
        self.assertTrue(set(valid["Confidence"]) <= {"High", "Medium"})
        not_valid = self.evidence[self.evidence["QualityStatus"] != "Valid"]
        self.assertTrue(set(not_valid["Confidence"]) <= {"Low"})
        self.assertTrue((self.evidence["OpportunityDerived"].astype(str).isin(["", "nan", "None", "<NA>"])).all())

    def test_valid_rows_have_exact_quotes_and_no_artifacts(self) -> None:
        valid = self.evidence[self.evidence["QualityStatus"] == "Valid"]
        for _, row in valid.iterrows():
            self.assertIn(row["EvidenceQuote"], row["ReviewText"])
            primary = [col for col in enrichment.EVIDENCE_COLUMNS if col in row.index]
            self.assertNotIn("REPLACE", " ".join(str(row[col]) for col in primary))

    def test_source_review_text_is_untouched(self) -> None:
        raw = pd.read_csv(PUBLIC / "evidence_log.csv", dtype=str, keep_default_na=False).set_index("ReviewID")["ReviewText"]
        derived = self.evidence.set_index("ReviewID")["ReviewText"]
        self.assertEqual(len(raw), len(derived))
        self.assertTrue(raw.sort_index().equals(derived.sort_index()))



class ProtectedStructureTests(unittest.TestCase):
    def test_protected_workflow_sheets_and_source_data_unchanged(self) -> None:
        import verify_protected_structures as verifier  # noqa: E402

        failures = [label for label, ok, _ in verifier.verify() if not ok]
        self.assertEqual(failures, [])

    def test_sample_input_is_real_snapshot_reviews(self) -> None:
        sample = pd.read_csv(ROOT / "sample_input" / "n8n_testdata_sample_8_real_reviews.csv", dtype=str, keep_default_na=False)
        snapshot = pd.read_csv(PUBLIC / "evidence_log.csv", dtype=str, keep_default_na=False)
        self.assertEqual(list(sample.columns), ["Title", "Review", "Review URL", "Rating", "Source", "Date"])
        self.assertEqual(len(sample), 8)
        known = set(snapshot["ReviewText"])
        for text in sample["Review"]:
            self.assertIn(text, known)


if __name__ == "__main__":
    unittest.main()

class ManualBenchmarkIntegrityTests(unittest.TestCase):
    def setUp(self) -> None:
        self.benchmark = pd.read_csv(ROOT / "golden_set" / "manual_benchmark_50_real_reviews.csv")
        self.source = pd.read_csv(PUBLIC / "evidence_log.csv")

    def test_benchmark_has_50_unique_real_source_reviews(self) -> None:
        self.assertEqual(len(self.benchmark), 50)
        self.assertEqual(self.benchmark["benchmark_id"].nunique(), 50)
        self.assertEqual(self.benchmark["source_review_id"].nunique(), 50)
        # The benchmark was frozen against the legacy 110-row snapshot, which also held
        # quick-service/InstaHelp rows that the current eligible dataset excludes. The
        # dataset is now the full 1,480 eligible reviews, so most benchmark IDs resolve
        # there; the remainder are still real reviews but outside the eligible scope.
        source_ids = set(self.source["ReviewID"].astype(str))
        resolvable = set(self.benchmark["source_review_id"].astype(str)) & source_ids
        self.assertGreaterEqual(len(resolvable), 40)
        for row in self.benchmark.to_dict("records"):
            self.assertTrue(str(row["review_text"]).strip(), row["benchmark_id"])

    def test_benchmark_source_mix_is_google_play_and_apple_app_store_only(self) -> None:
        self.assertEqual(self.benchmark["source"].value_counts().to_dict(), {"Google Play Store": 44, "Apple App Store": 6})

    def test_each_evidence_anchor_is_an_exact_source_substring(self) -> None:
        source_text = dict(zip(self.source["ReviewID"].astype(str), self.source["ReviewText"].astype(str)))
        for row in self.benchmark.to_dict("records"):
            anchor = str(row["evidence_anchor_exact_substring"])
            # Anchors must be exact substrings of the benchmark's own frozen review text.
            self.assertIn(anchor, str(row["review_text"]), row["benchmark_id"])
            # Where the source review is in the current dataset, the anchor must also be
            # an exact substring of that dataset row.
            if str(row["source_review_id"]) in source_text:
                self.assertIn(anchor, source_text[str(row["source_review_id"])], row["benchmark_id"])

    def test_all_cases_have_expected_theme_subtheme_and_sentiment(self) -> None:
        for field in ("expected_theme", "expected_subtheme", "expected_sentiment", "annotation_rationale"):
            self.assertTrue(self.benchmark[field].fillna("").astype(str).str.strip().ne("").all(), field)

    def test_benchmark_annotations_are_explicitly_disclosed_as_assistant_authored(self) -> None:
        self.assertTrue(self.benchmark["annotation_status"].str.contains("independent human adjudication recommended", case=False).all())

    def test_label_adjudication_register_preserves_original_benchmark_labels(self) -> None:
        register = pd.read_csv(ROOT / "data" / "audit" / "label_adjudication_register.csv").fillna("")
        self.assertEqual(len(register), 13)
        benchmark = self.benchmark.set_index("benchmark_id")
        for row in register.to_dict("records"):
            expected = benchmark.loc[row["benchmark_id"]]
            self.assertEqual(row["original_expected_theme"], expected["expected_theme"])
            self.assertEqual(row["original_expected_subtheme"], expected["expected_subtheme"])
            self.assertEqual(row["original_expected_sentiment"], expected["expected_sentiment"])
            self.assertIn("UNCHANGED", row["reference_label_status"])

    def test_mismatch_review_register_covers_all_39_historical_mismatch_cases(self) -> None:
        register = pd.read_csv(ROOT / "data" / "audit" / "manual_benchmark_mismatch_review_register.csv").fillna("")
        self.assertEqual(len(register), 39)
        self.assertEqual(register["benchmark_id"].nunique(), 39)
        self.assertTrue(register["case_review_note"].astype(str).str.strip().ne("").all())
        self.assertTrue(register["benchmark_label_status"].str.contains("human adjudication required", case=False).all())

class SubscriptionRenewalGroundingTests(unittest.TestCase):
    """Python mirror of the n8n concept groups for subscription / renewal wording (see check_js_python_parity.py)."""

    SUB = (
        "I booked a subscription but after the first time they increased the price by almost 1500 "
        "when trying to renew the same plan."
    )

    def test_equivalent_subscription_and_renewal_wording_is_grounded(self) -> None:
        for value in ("Subscribed customer faced renewal price rise", "Renewing the subscription cost more"):
            self.assertEqual(rules.ground_check(value, self.SUB)[1], "grounded", value)

    def test_subscription_wording_is_not_grounded_in_unrelated_reviews(self) -> None:
        unrelated = "I booked a refrigerator repair and the problem still was not fixed after the technician visited."
        self.assertEqual(rules.ground_check("Subscription renewal pricing", unrelated)[1], "rejected")
        self.assertEqual(rules.ground_check("Subscribed customer faced renewal price rise", unrelated)[1], "rejected")


class LiveRuntimeRegressionTests(unittest.TestCase):
    """Regression tests for the live Google Sheets dashboard runtime failure."""

    def _minimal_row(self, **overrides):
        row = {
            "ReviewID": "live-1",
            "ReviewText": "The cleaning was great and I will book again.",
            "Source": "Google Play Store",
            "Date": "2025-01-01",
            "ReviewURL": "",
            "Rating": "5",
            "Theme": "Service Experience",
            "Subtheme": "Other",
            "Sentiment": "Positive",
            "CustomerNeed": "Not mentioned",
            "Expectation": "Not mentioned",
            "Trigger": "Not mentioned",
            "PainPoint": "Not mentioned",
            "Experience": "Not mentioned",
            "RepeatBookingImpact": "Not mentioned",
            "RepeatBookingReason": "Not mentioned",
            "NonReturnSignal": "Not mentioned",
            "ReturnBehaviour": "Not mentioned",
            "Alternative": "Not mentioned",
            "UnmetNeed": "Not mentioned",
            "SegmentContext": "Not mentioned",
            "OpportunityScore": "",
            "EvidenceQuote": "The cleaning was great",
            "Confidence": "High",
            "HumanReviewFlag": "",
        }
        row.update(overrides)
        return row

    def test_missing_optional_human_review_flag_does_not_crash(self):
        row = self._minimal_row()
        del row["HumanReviewFlag"]
        frame = pd.DataFrame([row])
        # ensure all evidence columns present except the deleted one
        for col in enrichment.EVIDENCE_COLUMNS:
            if col not in frame.columns:
                frame[col] = ""
        enriched = enrichment.enrich_evidence(frame)
        self.assertIn("QualityStatus", enriched.columns)
        self.assertEqual(len(enriched), 1)

    def test_missing_opportunity_score_column_is_handled(self):
        row = self._minimal_row()
        del row["OpportunityScore"]
        frame = pd.DataFrame([row])
        for col in enrichment.EVIDENCE_COLUMNS:
            if col not in frame.columns:
                frame[col] = ""
        enriched = enrichment.enrich_evidence(frame)
        self.assertIn("OpportunityDerived", enriched.columns)
        self.assertTrue(pd.isna(enriched.loc[0, "OpportunityDerived"]))

    def test_opportunity_score_display_label_is_not_scored(self):
        row = self._minimal_row()
        frame = pd.DataFrame([row])
        enriched = enrichment.enrich_evidence(frame)
        value = enriched.loc[0, "OpportunityDerived"] if "OpportunityDerived" in enriched.columns else None
        try:
            missing = pd.isna(value)
        except (TypeError, ValueError):
            missing = value is None
        label = "Not scored" if missing else str(value)
        self.assertEqual(label, "Not scored")

    def test_enrichment_preserves_review_text_for_live_data(self):
        row = self._minimal_row()
        frame = pd.DataFrame([row])
        enriched = enrichment.enrich_evidence(frame)
        self.assertEqual(enriched.loc[0, "ReviewText"], row["ReviewText"])


class DashboardRuntimeRegressionTests(unittest.TestCase):
    """Regression tests for direct DataFrame/Series column access in the dashboard."""

    @classmethod
    def setUpClass(cls):
        import sys
        from pathlib import Path
        dashboard_dir = str(Path(__file__).resolve().parents[1] / "dashboard")
        if dashboard_dir not in sys.path:
            sys.path.insert(0, dashboard_dir)
        import app as dashboard_app  # noqa: E402
        cls.app = dashboard_app
        import pandas as pd
        cls.pd = pd

    def test_quote_verification_scan_missing_columns(self):
        frame = self.pd.DataFrame([{"ReviewText": "hello"}])
        self.assertEqual(self.app.quote_verification_scan(frame), (0, 0, 1))

    def test_quote_verification_scan_empty(self):
        frame = self.pd.DataFrame(columns=["EvidenceQuote", "ReviewText"])
        self.assertEqual(self.app.quote_verification_scan(frame), (0, 0, 0))

    def test_sentiment_counts_missing_column(self):
        frame = self.pd.DataFrame([{"Theme": "x"}])
        self.assertEqual(self.app.sentiment_counts(frame), (0, 0, 0))

    def test_completeness_scan_missing_columns(self):
        frame = self.pd.DataFrame([{"Theme": "x"}])
        report = self.app.completeness_scan(frame, self.pd.DataFrame())
        self.assertIsInstance(report, dict)

    def test_build_funnel_missing_columns(self):
        frame = self.pd.DataFrame([{"Theme": "x"}])
        metrics = self.pd.DataFrame(columns=["metric", "value"])
        funnel = self.app.build_funnel(metrics, frame)
        self.assertFalse(funnel.empty is None)

    def test_artifact_scan_missing_columns(self):
        frame = self.pd.DataFrame([{"Theme": "x"}])
        result = self.app.artifact_scan(frame)
        self.assertEqual(result, (0, 0, 0))

    def test_normalise_evidence_adds_provenance_columns(self):
        frame = self.pd.DataFrame([{"ReviewID": "r1", "ReviewText": "hello", "Theme": "x"}])
        ev = self.app.normalise_evidence(frame)
        self.assertIn("AnalysisModel", ev.columns)
        self.assertIn("AnalysisMethod", ev.columns)
        # Must be null (not empty string) so downstream fillna/merge logic works.
        self.assertTrue(self.pd.isna(ev["AnalysisModel"].iloc[0]))
        self.assertTrue(self.pd.isna(ev["AnalysisMethod"].iloc[0]))

    def test_provenance_rendering_no_crash_local(self):
        # Full dashboard render in local CSV mode (exercises provenance section).
        from streamlit.testing.v1 import AppTest
        at = AppTest.from_file(str(self.app.__file__.replace("\\", "/")), default_timeout=180)
        at.run()
        self.assertEqual(len(at.exception), 0, [str(e) for e in at.exception])

    def test_provenance_rendering_mocked_sheets(self):
        import textwrap
        from pathlib import Path
        from streamlit.testing.v1 import AppTest
        dashboard_dir = Path(self.app.__file__).resolve().parent
        wrapper = dashboard_dir / "_app_test_sheets_mock.py"
        wrapper_content = textwrap.dedent(r'''
            import sys
            from pathlib import Path
            D = Path(__file__).resolve().parent
            if str(D) not in sys.path:
                sys.path.insert(0, str(D))
            import pandas as pd
            import enrichment

            def _build_bundle():
                base = pd.read_csv(str(D / "data" / "public" / "evidence_log.csv"), dtype=str, keep_default_na=False).head(55)
                ev = base.copy()
                for c in ("AnalysisModel", "AnalysisMethod"):
                    if c in ev.columns:
                        ev = ev.drop(columns=[c])
                import app as _am
                ev = _am.normalise_evidence(ev)
                for c in ("AnalysisModel", "AnalysisMethod"):
                    if c in ev.columns:
                        ev = ev.drop(columns=[c])
                agg = enrichment.aggregate_valid(ev)
                metrics = enrichment.build_metrics(ev, agg, {})
                bias = enrichment.build_bias(ev, metrics)
                sources = enrichment.build_sources(ev)
                return _am.DataBundle(
                    evidence=ev, aggregate=agg, bias=bias, metrics=metrics, sources=sources,
                    legacy_bias=pd.DataFrame(), source="Google Sheets (read-only)",
                    fetched_at=__import__("datetime").datetime.now().astimezone(),
                    sheet_row_counts={"Evidence_Log": len(ev), "Analysis_Results": 27, "Bias_Analysis": 9},
                )

            def _mock_local():
                return _build_bundle()

            def _mock_google():
                return _build_bundle()

            ns = {"__name__": "__main__", "__file__": str(D / "app.py")}
            ns["load_local_data"] = _mock_local
            ns["load_google_data"] = _mock_google
            code = open(str(D / "app.py"), encoding="utf-8").read()
            exec(compile(code, str(D / "app.py"), "exec"), ns)
        ''')
        wrapper.write_text(wrapper_content, encoding="utf-8")
        try:
            at = AppTest.from_file(str(wrapper), default_timeout=240)
            at.run()
            self.assertEqual(len(at.exception), 0, [str(e) for e in at.exception])
        finally:
            try:
                wrapper.unlink()
            except OSError:
                pass

    def test_format_time_converts_utc_to_ist(self):
        from datetime import datetime, timezone
        dt = datetime(2025, 1, 1, 20, 0, tzinfo=timezone.utc)
        self.assertEqual(self.app.format_time(dt), "02 Jan 2025, 01:30 IST")

    def test_format_time_utc_to_ist_date_rollover(self):
        from datetime import datetime, timezone
        dt = datetime(2025, 12, 31, 19, 0, tzinfo=timezone.utc)
        self.assertEqual(self.app.format_time(dt), "01 Jan 2026, 00:30 IST")

    def test_format_time_none(self):
        self.assertEqual(self.app.format_time(None), "No successful live refresh yet")

    def test_to_ist_naive_assumed_utc(self):
        from datetime import datetime
        dt = datetime(2025, 1, 1, 20, 0)
        ist = self.app.to_ist(dt)
        self.assertEqual(ist.strftime("%d %b %Y, %H:%M %Z"), "02 Jan 2025, 01:30 IST")

    def test_to_ist_aliases(self):
        from datetime import datetime, timezone
        dt = datetime(2025, 1, 1, 20, 0, tzinfo=timezone.utc)
        self.assertEqual(self.app.convert_to_ist(dt), self.app.to_ist(dt))
        self.assertEqual(self.app.utc_to_ist(dt), self.app.to_ist(dt))

    def test_success_message_renders_without_exception(self):
        from streamlit.testing.v1 import AppTest
        at = AppTest.from_file(str(self.app.__file__.replace("\\", "/")), default_timeout=180)
        at.session_state["live_success_message"] = "Live refresh successful: 02 Jan 2025, 01:30 IST"
        at.run()
        self.assertEqual(len(at.exception), 0, [str(e) for e in at.exception])

    def test_success_message_styling_accessible(self):
        with open(self.app.__file__, encoding="utf-8") as handle:
            source = handle.read()
        self.assertIn("#0b1f2a", source)
        self.assertIn("stAlert", source)

    def test_refresh_success_path_sets_message_in_source(self):
        # Source-level guard: a successful load must (re)establish the success
        # message with the IST-converted timestamp.
        with open(self.app.__file__, encoding="utf-8") as handle:
            source = handle.read()
        self.assertIn('st.session_state.live_success_message = (', source)
        self.assertIn('format_time(data_bundle.fetched_at)', source)
        self.assertIn('st.rerun()', source)

    def test_refresh_failure_path_clears_message_in_source(self):
        with open(self.app.__file__, encoding="utf-8") as handle:
            source = handle.read()
        # The except branch must clear the success message on failure.
        self.assertIn('st.session_state.live_success_message = ""', source)

    def test_success_card_inline_styling_visible(self):
        with open(self.app.__file__, encoding="utf-8") as handle:
            source = handle.read()
        self.assertIn("color:#0b1f2a", source)
        self.assertIn("background:#e4f2e8", source)

