"""Retrospective evaluation of the saved review-analysis snapshot against the 50-case manual benchmark.

This does NOT run Ollama or the current n8n workflow. It compares stored historical
analysis fields with assistant-authored benchmark labels for transparent offline QA.
"""
from __future__ import annotations

import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "dashboard" / "data" / "public"
BENCH = ROOT / "golden_set" / "manual_benchmark_50_real_reviews.csv"
OUT = ROOT / "data" / "audit"
sys.path.insert(0, str(ROOT / "scripts"))
import discovery_rules as rules  # noqa: E402


def norm(value: object) -> str:
    return re.sub(r"\s+", " ", str(value).strip().casefold())


def confusion(expected: list[str], predicted: list[str]) -> dict[str, dict[str, int]]:
    labels = sorted(set(expected) | set(predicted))
    matrix = {e: {p: 0 for p in labels} for e in labels}
    for e, p in zip(expected, predicted):
        matrix[e][p] += 1
    return matrix


def score(expected: list[str], predicted: list[str]) -> dict[str, object]:
    correct = sum(norm(a) == norm(b) for a, b in zip(expected, predicted))
    return {"correct": correct, "total": len(expected), "accuracy": round(correct / len(expected), 4) if expected else None}


def main() -> None:
    bench = pd.read_csv(BENCH).fillna("")
    source = pd.read_csv(PUBLIC / "evidence_log.csv").fillna("")
    source = source.set_index(source["ReviewID"].astype(str), drop=False)
    actual = source.loc[bench["source_review_id"].astype(str)].reset_index(drop=True)

    expected_theme = bench["expected_theme"].astype(str).tolist()
    predicted_theme = actual["Theme"].astype(str).tolist()
    expected_sub = [rules.normalize_subtheme(x) for x in bench["expected_subtheme"].astype(str)]
    predicted_sub = [rules.normalize_subtheme(x) for x in actual["Subtheme"].astype(str)]
    expected_sent = bench["expected_sentiment"].astype(str).tolist()
    predicted_sent = actual["Sentiment"].astype(str).tolist()

    quote_exact = []
    mismatch_ids = set()
    per_case = []
    for i, row in bench.iterrows():
        saved = actual.iloc[i]
        review = str(row["review_text"])
        quote = str(saved.get("EvidenceQuote", ""))
        qok = bool(quote and quote in review)
        quote_exact.append(qok)
        theme_ok = norm(expected_theme[i]) == norm(predicted_theme[i])
        sub_ok = norm(expected_sub[i]) == norm(predicted_sub[i])
        sent_ok = norm(expected_sent[i]) == norm(predicted_sent[i])
        if not (theme_ok and sub_ok and sent_ok and qok):
            mismatch_ids.add(str(row["benchmark_id"]))
        per_case.append({
            "benchmark_id": row["benchmark_id"],
            "source_review_id": row["source_review_id"],
            "expected_theme": expected_theme[i], "stored_theme": predicted_theme[i], "theme_match": theme_ok,
            "expected_subtheme": expected_sub[i], "stored_subtheme": predicted_sub[i], "subtheme_match": sub_ok,
            "expected_sentiment": expected_sent[i], "stored_sentiment": predicted_sent[i], "sentiment_match": sent_ok,
            "stored_evidence_quote": quote, "quote_exact_substring": qok,
            "review_text": review
        })

    metrics = {
        "evaluation_type": "Retrospective comparison of saved snapshot; not live model inference",
        "benchmark_cases": len(bench),
        "benchmark_label_status": "Assistant-authored manual labels; independent human adjudication recommended",
        "theme": score(expected_theme, predicted_theme),
        "subtheme_after_existing_alias_normalization": score(expected_sub, predicted_sub),
        "sentiment": score(expected_sent, predicted_sent),
        "evidence_quote_exact_substring": {"correct": sum(quote_exact), "total": len(quote_exact), "accuracy": round(sum(quote_exact)/len(quote_exact), 4)},
        "cases_with_any_theme_subtheme_sentiment_or_quote_mismatch": len(mismatch_ids),
        "unsupported_inference_rate": None,
        "unsupported_inference_note": "Not measurable from this retrospective comparison alone; requires independent field-by-field human adjudication.",
        "live_model_inference": False,
        "ollama_available": False,
    }
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "manual_benchmark_evaluation.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    pd.DataFrame(per_case).to_csv(OUT / "manual_benchmark_case_results.csv", index=False, encoding="utf-8-sig")

    for name, exp, pred in [
        ("theme", expected_theme, predicted_theme),
        ("subtheme", expected_sub, predicted_sub),
        ("sentiment", expected_sent, predicted_sent),
    ]:
        matrix = confusion([norm(x) for x in exp], [norm(x) for x in pred])
        pd.DataFrame(matrix).T.to_csv(OUT / f"manual_benchmark_{name}_confusion.csv", encoding="utf-8-sig")
    print(json.dumps(metrics, indent=2))


if __name__ == "__main__":
    main()
