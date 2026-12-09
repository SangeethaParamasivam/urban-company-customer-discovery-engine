from __future__ import annotations

import importlib.util
import json
import os
import sys
from collections.abc import Mapping
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo
from typing import Any, Optional

import pandas as pd
import plotly.express as px
import streamlit as st

ROOT = Path(__file__).parent
SCRIPTS = ROOT.parent / "scripts"
if str(SCRIPTS) not in sys.path:
    sys.path.insert(0, str(SCRIPTS))

import discovery_rules as rules  # noqa: E402
import enrichment  # noqa: E402

DATA = Path(os.getenv("UC_DATA_DIR", str(ROOT / "data" / "public"))).resolve()
# The development spreadsheet ID is intentionally not published. Live Google Sheets
# mode is configured per deployment via GOOGLE_SHEETS_SPREADSHEET_ID (env or
# Streamlit secret); the bundled CSV snapshot is the default data source.
DEFAULT_SPREADSHEET_ID = ""
SHEETS_SCOPE = ["https://www.googleapis.com/auth/spreadsheets.readonly"]

EVIDENCE_COLUMNS = [
    "ReviewID", "ReviewText", "Source", "Date", "ReviewURL", "Rating", "Theme",
    "Subtheme", "Sentiment", "CustomerNeed", "Expectation", "Trigger", "PainPoint",
    "Experience", "RepeatBookingImpact", "RepeatBookingReason", "NonReturnSignal",
    "ReturnBehaviour", "Alternative", "UnmetNeed", "SegmentContext",
    "OpportunityScore", "EvidenceQuote", "Confidence", "HumanReviewFlag",
]

LIVE_AGGREGATE_COLUMNS = [
    "Theme", "Subtheme", "Mentions", "NegativeMentions", "PositiveMentions",
    "NeutralMentions", "AverageSeverity", "ThemePriorityScore", "CustomerNeeds",
    "CustomerExpectations", "PainPoints", "UnmetNeeds", "ReturnBookingSignals",
    "Alternatives", "SampleQuotes", "AverageOpportunityScore",
]

BIAS_COLUMNS = [
    "TotalAnalyzedReviews", "NegativeReviews", "PositiveReviews", "NeutralReviews",
    "SentimentDistribution", "BiasObservation", "ValidationMethod",
]

AGGREGATE_NUMERIC_COLUMNS = [
    "Mentions", "NegativeMentions", "PositiveMentions", "NeutralMentions",
    "AverageSeverity", "ThemePriorityScore", "AverageOpportunityScore",
]

DISPLAY_AGGREGATE_COLUMNS = [
    "Subtheme", "Mentions", "NegativeMentions", "PositiveMentions",
    "NeutralMentions", "AverageSeverity", "ThemePriorityScore",
    "AverageOpportunityScore",
]

GOOGLE_TABS = {
    "Analysis_Results": LIVE_AGGREGATE_COLUMNS,
    "Evidence_Log": EVIDENCE_COLUMNS,
    "Bias_Analysis": BIAS_COLUMNS,
}


class SheetSchemaError(ValueError):
    pass


@dataclass
class DataBundle:
    evidence: pd.DataFrame
    aggregate: pd.DataFrame
    bias: Optional[pd.DataFrame]
    metrics: pd.DataFrame
    sources: pd.DataFrame
    legacy_bias: Optional[pd.DataFrame]
    source: str
    fetched_at: Optional[datetime]
    sheet_row_counts: Optional[dict[str, int]] = None


st.set_page_config(page_title="Urban Company | Discovery Engine", page_icon="🔎", layout="wide")


def normalise_evidence(frame: pd.DataFrame) -> pd.DataFrame:
    ev = enrichment.enrich_evidence(frame)
    # Defensive: ensure derived columns exist even if enrichment was partial or
    # the source frame was incomplete (e.g. a partially populated live sheet).
    # These are never fabricated; missing values stay null/empty.
    derived_columns = [
        "Segment", "Eligible", "QuoteStatus", "QuoteVerified", "TaxonomyCorrected",
        "QualityStatus", "RepeatImpactDerived", "RepeatReasonDerived",
        "NonReturnSignalDerived", "ReturnBehaviourDerived", "SeverityDerived",
        "OpportunityDerived", "LanguageBucket", "DateParsed", "RatingNum",
        "OpportunityNum", "SeverityNum",
    ]
    for column in derived_columns:
        if column not in ev.columns:
            ev[column] = pd.NA if column.endswith(("Num", "Derived")) else ""
    # Provenance is dashboard-only and absent from Google Sheets. Ensure these
    # columns always exist (as null, not empty string) so downstream merge logic
    # and rendering never hit a KeyError, even on older deployed code paths.
    for column in ("AnalysisModel", "AnalysisMethod"):
        if column not in ev.columns:
            ev[column] = pd.NA
    return ev


def normalise_aggregate(frame: pd.DataFrame) -> pd.DataFrame:
    agg = frame.copy()
    for col in ["Theme", "Subtheme"]:
        if col not in agg.columns:
            agg[col] = ""
        agg[col] = agg[col].fillna("").astype(str).str.strip()
    for col in AGGREGATE_NUMERIC_COLUMNS:
        if col not in agg.columns:
            agg[col] = pd.NA
        agg[col] = pd.to_numeric(agg[col], errors="coerce")
    return agg[agg["Theme"].ne("")].reset_index(drop=True)


def read_local_csv(name: str) -> Optional[pd.DataFrame]:
    path = DATA / name
    if not path.exists():
        return None
    return pd.read_csv(path, dtype=str, keep_default_na=False)


@st.cache_data(show_spinner=False)
def load_local_data() -> DataBundle:
    derived_evidence = read_local_csv("dashboard_evidence.csv")
    if derived_evidence is not None:
        evidence = normalise_evidence(derived_evidence)
        source = "Local derived CSV"
    else:
        fallback = read_local_csv("evidence_log.csv")
        if fallback is None:
            raise FileNotFoundError(f"No evidence snapshot found in {DATA}")
        evidence = normalise_evidence(fallback)
        source = "Local CSV fallback"

    # Per-review analysis provenance (LLM vs deterministic rule-based pass).
    # The method label is copied straight from the analysis checkpoint. This file
    # is dashboard-only and is not part of the Google Sheets schema, so its
    # columns may be absent; handle that gracefully instead of crashing.
    provenance = read_local_csv("dashboard_provenance.csv")
    if provenance is not None and "ReviewID" in provenance.columns and "AnalysisMethod" in provenance.columns:
        provenance_columns = ["ReviewID", "AnalysisMethod"]
        if "AnalysisModel" in provenance.columns:
            provenance_columns.insert(1, "AnalysisModel")
        provenance = provenance[provenance_columns].copy()
        if "AnalysisModel" not in provenance.columns:
            provenance["AnalysisModel"] = ""
        evidence = evidence.merge(
            provenance[["ReviewID", "AnalysisModel", "AnalysisMethod"]],
            on="ReviewID",
            how="left",
            suffixes=("", "_provenance"),
        )
        # Prefer any provenance values already present on the evidence frame.
        for column in ("AnalysisModel", "AnalysisMethod"):
            provenance_column = f"{column}_provenance"
            if provenance_column in evidence.columns:
                if column not in evidence.columns:
                    evidence[column] = evidence[provenance_column]
                else:
                    evidence[column] = evidence[column].fillna(evidence[provenance_column])
                evidence = evidence.drop(columns=[provenance_column])
        evidence["AnalysisMethod"] = evidence["AnalysisMethod"].fillna("Not individually analysed")
        evidence["AnalysisModel"] = evidence["AnalysisModel"].fillna("")
    else:
        if "AnalysisModel" not in evidence.columns:
            evidence["AnalysisModel"] = ""
        if "AnalysisMethod" not in evidence.columns:
            evidence["AnalysisMethod"] = "Method not recorded"
        else:
            evidence["AnalysisMethod"] = evidence["AnalysisMethod"].fillna("Method not recorded")
        evidence["AnalysisModel"] = evidence["AnalysisModel"].fillna("")

    # Recompute all derived views from this same enriched evidence frame so
    # validity, aggregate counts, and bias figures cannot drift apart.
    aggregate = enrichment.aggregate_valid(evidence)

    legacy_metrics = read_local_csv("dashboard_metrics.csv")
    audit_metrics = enrichment.metric_lookup(legacy_metrics)
    metrics = enrichment.build_metrics(evidence, aggregate, audit_metrics)

    legacy_sources = read_local_csv("dashboard_sources.csv")
    sources = enrichment.build_sources(evidence, legacy_sources)

    bias = enrichment.build_bias(evidence, metrics)
    legacy_bias = read_local_csv("bias_analysis.csv")
    if legacy_bias is not None:
        legacy_bias = legacy_bias.tail(1)

    return DataBundle(
        evidence=evidence,
        aggregate=aggregate,
        bias=bias,
        metrics=metrics,
        sources=sources,
        legacy_bias=legacy_bias,
        source=source,
        fetched_at=None,
    )


def _secrets_available() -> bool:
    candidates = [
        Path.cwd() / ".streamlit" / "secrets.toml",
        ROOT / ".streamlit" / "secrets.toml",
        Path.home() / ".streamlit" / "secrets.toml",
    ]
    if any(path.is_file() for path in candidates):
        return True
    # Streamlit Community Cloud (and some local setups) inject secrets without a
    # detectable file; try the secrets accessor directly and treat any failure as
    # "not available" so callers fall back to environment variables.
    try:
        _ = st.secrets
        return True
    except Exception:
        return False


def _secret_value(*keys: str) -> Optional[str]:
    if _secrets_available():
        for key in keys:
            try:
                value = st.secrets[key]
                if value not in (None, ""):
                    return str(value)
            except Exception:
                pass
    for key in keys:
        value = os.getenv(key)
        if value:
            return value
    return None


def _secret_section(*keys: str) -> Optional[dict[str, Any]]:
    if _secrets_available():
        for key in keys:
            try:
                section = st.secrets[key]
                if isinstance(section, Mapping):
                    return {str(name): section[name] for name in section}
            except Exception:
                pass
    return None


def get_google_config() -> Optional[tuple[str, str, Any]]:
    spreadsheet_id = _secret_value(
        "GOOGLE_SHEETS_SPREADSHEET_ID", "google_sheets_spreadsheet_id"
    ) or DEFAULT_SPREADSHEET_ID
    if not spreadsheet_id:
        # Live refresh needs an explicit spreadsheet ID; there is no bundled
        # default so that no project spreadsheet is ever hardcoded.
        return None

    info = _secret_section("gcp_service_account", "google_service_account")
    if info:
        return spreadsheet_id, "info", info

    raw_json = _secret_value("GOOGLE_SERVICE_ACCOUNT_JSON")
    if raw_json:
        stripped = raw_json.strip()
        if stripped.startswith("{"):
            return spreadsheet_id, "info", json.loads(stripped)
        if Path(stripped).exists():
            return spreadsheet_id, "file", stripped

    credentials_path = _secret_value("GOOGLE_APPLICATION_CREDENTIALS")
    if credentials_path and Path(credentials_path).exists():
        return spreadsheet_id, "file", credentials_path

    return None


def google_packages_available() -> bool:
    try:
        return (
            importlib.util.find_spec("gspread") is not None
            and importlib.util.find_spec("google.oauth2.service_account") is not None
        )
    except (ImportError, ModuleNotFoundError, ValueError):
        return False


def google_configuration_status() -> tuple[bool, str]:
    try:
        config = get_google_config()
        if config is None:
            return False, "Not configured. Add a read-only service account and spreadsheet ID to enable live refresh."
        if not google_packages_available():
            return False, "Google client packages are not installed. Run pip install -r requirements.txt."
        return True, "Read-only service account configured."
    except Exception as exc:
        return False, f"Configuration error ({type(exc).__name__})."


def _frame_from_sheet_values(
    tab: str, values: list[list[str]], expected: list[str], allow_empty: bool = False
) -> pd.DataFrame:
    if not values:
        raise SheetSchemaError(f"{tab} is empty. Expected a header row and data rows.")

    headers = [str(value).strip() for value in values[0]]
    while headers and not headers[-1]:
        headers.pop()

    if headers != expected:
        missing = [col for col in expected if col not in headers]
        extra = [col for col in headers if col not in expected]
        parts = [f"{tab} schema mismatch: expected {len(expected)} columns, found {len(headers)}."]
        if missing:
            parts.append("Missing: " + ", ".join(missing) + ".")
        if extra:
            parts.append("Unexpected: " + ", ".join(extra) + ".")
        if not missing and not extra:
            parts.append("Column order differs from the expected schema.")
        raise SheetSchemaError(" ".join(parts))

    width = len(expected)
    rows = []
    for raw in values[1:]:
        if not any(str(cell).strip() for cell in raw):
            continue
        if len(raw) > width and any(str(cell).strip() for cell in raw[width:]):
            raise SheetSchemaError(f"{tab} contains data beyond the expected {width} columns.")
        rows.append((raw + [""] * width)[:width])

    if not rows and not allow_empty:
        raise SheetSchemaError(f"{tab} has headers but no data rows.")

    return pd.DataFrame(rows, columns=expected, dtype=str).fillna("")


@st.cache_data(show_spinner=False)
def load_google_data() -> DataBundle:
    config = get_google_config()
    if config is None:
        raise RuntimeError("Google Sheets read-only credentials are not configured.")
    if not google_packages_available():
        raise RuntimeError("Google client packages are not installed. Run pip install -r requirements.txt.")

    import gspread
    from google.oauth2.service_account import Credentials

    spreadsheet_id, mode, payload = config
    if mode == "info":
        credentials = Credentials.from_service_account_info(payload, scopes=SHEETS_SCOPE)
    else:
        credentials = Credentials.from_service_account_file(payload, scopes=SHEETS_SCOPE)

    client = gspread.authorize(credentials)
    try:
        sheet = client.open_by_key(spreadsheet_id)
    except Exception as exc:
        raise RuntimeError(
            "Spreadsheet could not be opened. Check the spreadsheet ID and sharing."
        ) from exc

    tables = {}
    for tab, expected in GOOGLE_TABS.items():
        try:
            worksheet = sheet.worksheet(tab)
        except Exception as exc:
            raise RuntimeError(
                f"Tab '{tab}' was not found in the spreadsheet."
            ) from exc
        try:
            values = worksheet.get_all_values()
        except Exception as exc:
            raise RuntimeError(f"Could not read tab '{tab}' from Google Sheets.") from exc
        tables[tab] = _frame_from_sheet_values(
            tab, values, expected, allow_empty=(tab != "Evidence_Log")
        )

    evidence = normalise_evidence(tables["Evidence_Log"])
    evidence = evidence[evidence["ReviewID"].ne("")]
    evidence = evidence.drop_duplicates(subset=["ReviewID"], keep="last").reset_index(drop=True)

    if evidence.empty:
        raise SheetSchemaError("Evidence_Log has no usable review rows.")

    aggregate = enrichment.aggregate_valid(evidence)
    metrics = enrichment.build_metrics(evidence, aggregate, {})
    bias_frame = enrichment.build_bias(evidence, metrics)
    sources = enrichment.build_sources(evidence)

    return DataBundle(
        evidence=evidence,
        aggregate=aggregate,
        bias=bias_frame,
        metrics=metrics,
        sources=sources,
        legacy_bias=tables["Bias_Analysis"].tail(1),
        source="Google Sheets (read-only)",
        fetched_at=datetime.now(timezone.utc),
        sheet_row_counts={tab: len(frame) for tab, frame in tables.items()},
    )


def friendly_google_error(exc: Exception) -> str:
    if isinstance(exc, (SheetSchemaError, RuntimeError)):
        return str(exc)
    text = str(exc)
    lower = text.lower()
    if "could not deserialize" in lower or "private key" in lower or "invalid_grant" in lower:
        return "Google service-account credentials are invalid. Check the private key and client email in Streamlit Secrets."
    if "403" in text or "permission" in lower or "forbidden" in lower:
        return "Google Sheets permission denied. Share the spreadsheet with the service-account email as Viewer."
    if "404" in text or "not found" in lower or "worksheet" in lower:
        return "Spreadsheet or tab not found. Check the spreadsheet ID, tab names, and sharing."
    if "quota" in lower:
        return "Google Sheets API quota exceeded. Try again later."
    if "api" in lower and "disabled" in lower:
        return "Google Sheets API is not enabled for the service-account project."
    if "credentials" in lower or "unauthorized" in lower:
        return "Google authentication failed. Check the service-account JSON in Streamlit Secrets."
    return f"Live refresh failed ({type(exc).__name__}). Using local CSV."


IST = ZoneInfo("Asia/Kolkata")


def to_ist(value: Optional[datetime]) -> Optional[datetime]:
    """Convert a timestamp to Asia/Kolkata (IST).

    Naive timestamps are assumed to be UTC so the conversion is always
    timezone-aware and never just a relabelled wall-clock value.
    """
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(IST)


# Backwards/alternative names for the same conversion (used by tests/callers).
convert_to_ist = to_ist
utc_to_ist = to_ist


def format_time(value: Optional[datetime]) -> str:
    if value is None:
        return "No successful live refresh yet"
    ist_value = to_ist(value)
    if ist_value is None:
        return "No successful live refresh yet"
    return ist_value.strftime("%d %b %Y, %H:%M %Z").strip()


def metric_text(metrics: Optional[pd.DataFrame], name: str, default: str = "—") -> str:
    if metrics is None or metrics.empty or "metric" not in metrics.columns:
        return default
    row = metrics[metrics["metric"].astype(str) == name]
    if row.empty:
        return default
    value = row.iloc[0].get("value", "")
    text = str(value).strip()
    if text == "" or text.lower() in {"nan", "none"}:
        return default
    return text


def metric_number(metrics: Optional[pd.DataFrame], name: str, default: int = 0) -> int:
    text = metric_text(metrics, name, "")
    try:
        return int(float(text.replace(",", "")))
    except Exception:
        return default


def metric_display(metrics: Optional[pd.DataFrame], name: str, default: str = "—") -> str:
    value = metric_number(metrics, name, default=-1)
    return default if value < 0 else f"{value:,}"


def merge_live_metrics(live: Optional[pd.DataFrame], local: Optional[pd.DataFrame]) -> pd.DataFrame:
    if live is None or live.empty:
        return local if local is not None else pd.DataFrame(columns=["metric", "value", "category", "notes"])
    if local is None or local.empty or "metric" not in local.columns:
        return live
    merged = live.copy()
    local_lookup = {
        str(row["metric"]): row for _, row in local.iterrows() if str(row.get("metric", "")).strip()
    }
    for index, row in merged.iterrows():
        name = str(row.get("metric", ""))
        text = str(row.get("value", "")).strip()
        if name in local_lookup and text == "":
            merged.at[index, "value"] = local_lookup[name].get("value", "")
    existing = set(merged["metric"].astype(str))
    append = local[~local["metric"].astype(str).isin(existing)]
    return pd.concat([merged, append], ignore_index=True)


def build_funnel(metrics: Optional[pd.DataFrame], evidence: pd.DataFrame) -> pd.DataFrame:
    frame = pd.DataFrame(
        [
            {"Stage": "Raw collected", "Records": metric_number(metrics, "raw_total_records")},
            {
                "Stage": "Eligible customer feedback",
                "Records": metric_number(metrics, "raw_eligible_customer_feedback_records"),
            },
            {
                "Stage": "Processed snapshot",
                "Records": metric_number(metrics, "processed_snapshot_rows", len(evidence)),
            },
            {
                "Stage": "Eligible processed",
                "Records": metric_number(
                    metrics, "processed_eligible_rows",
                    int(evidence["Eligible"].sum()) if "Eligible" in evidence.columns else 0,
                ),
            },
            {
                "Stage": "Valid evidence",
                "Records": metric_number(
                    metrics, "processed_valid_rows",
                    int((evidence["QualityStatus"] == "Valid").sum()) if "QualityStatus" in evidence.columns else 0,
                ),
            },
        ]
    )
    return frame[frame["Records"] > 0]


def merge_live_sources(live: Optional[pd.DataFrame], local: Optional[pd.DataFrame]) -> pd.DataFrame:
    if live is None or live.empty:
        return local if local is not None else pd.DataFrame()
    if local is None or local.empty or "source" not in local.columns:
        return live
    merged = live.copy()
    local_lookup = {
        str(row["source"]): row for _, row in local.iterrows() if str(row.get("source", "")).strip()
    }
    for index, row in merged.iterrows():
        source = str(row.get("source", ""))
        if source not in local_lookup:
            continue
        try:
            raw_records = float(str(row.get("raw_records", "0")).replace(",", "") or 0)
        except Exception:
            raw_records = 0
        if raw_records == 0:
            merged.at[index, "raw_records"] = local_lookup[source].get("raw_records", 0)
            merged.at[index, "raw_share_pct"] = local_lookup[source].get("raw_share_pct", 0)
    return merged


def bias_number(bias: Optional[pd.DataFrame], column: str) -> Optional[int]:
    if bias is None or bias.empty or column not in bias.columns:
        return None
    try:
        return int(float(str(bias.iloc[-1][column]).replace(",", "").strip()))
    except Exception:
        return None


def bias_text(bias: Optional[pd.DataFrame], column: str) -> str:
    if bias is None or bias.empty or column not in bias.columns:
        return ""
    return str(bias.iloc[-1][column]).strip()


def sentiment_counts(frame: pd.DataFrame) -> tuple[int, int, int]:
    if "Sentiment" not in frame.columns:
        return 0, 0, 0
    values = frame["Sentiment"].fillna("").astype(str).str.lower()
    negative = int(values.eq("negative").sum())
    positive = int(values.eq("positive").sum())
    neutral = int(values.eq("neutral").sum())
    return negative, positive, neutral


def artifact_scan(frame: pd.DataFrame, exclude: tuple[str, ...] = ()) -> tuple[int, int, int]:
    exact_replace = 0
    repeat_prefix = 0
    affected_rows: set[int] = set()
    for column in frame.columns:
        if column in exclude:
            continue
        values = frame[column].fillna("").astype(str)
        exact = values.str.strip().str.upper().eq("REPLACE")
        repeat = values.str.lstrip().str.upper().str.startswith("REPEAT:")
        exact_replace += int(exact.sum())
        repeat_prefix += int(repeat.sum())
        affected_rows.update(frame.index[exact | repeat].tolist())
    return exact_replace, repeat_prefix, len(affected_rows)


# Light editorial analytics palette: muted blue, teal, soft coral, warm neutrals.
CHART_COLORS = {
    "blue": "#2F6690",
    "teal": "#3E8E86",
    "coral": "#D97757",
    "sand": "#C2A15B",
    "slate": "#9BA9B4",
    "mauve": "#9C6B8E",
}
CHART_SEQUENCE = [
    "#2F6690", "#3E8E86", "#D97757", "#C2A15B",
    "#9C6B8E", "#7A9E7E", "#9BA9B4", "#8B7B6B",
]
CHART_TEXT = "#33475B"
CHART_GRID = "#EAE7DF"
CHART_AXIS_LINE = "#D9D5CB"


def style_chart(
    fig: Any,
    height: int = 420,
    *,
    show_legend: bool = False,
    legend_orientation: str = "v",
) -> Any:
    """Apply the dashboard's light editorial chart theme to any Plotly figure."""
    fig.update_layout(
        template="plotly_white",
        height=height,
        paper_bgcolor="#FFFFFF",
        plot_bgcolor="#FFFFFF",
        colorway=CHART_SEQUENCE,
        font=dict(family="Inter, 'Segoe UI', Arial, sans-serif", size=13, color=CHART_TEXT),
        title=dict(font=dict(size=15, color="#172a3a"), x=0, xanchor="left", pad=dict(b=8)),
        margin=dict(l=8, r=24, t=56, b=12),
        showlegend=show_legend,
        legend=dict(
            orientation=legend_orientation,
            bgcolor="rgba(0,0,0,0)",
            borderwidth=0,
            font=dict(size=12, color=CHART_TEXT),
            title=dict(font=dict(size=12, color="#647482")),
        ),
        hoverlabel=dict(
            bgcolor="#FFFFFF",
            bordercolor="#DCD8CE",
            font=dict(size=12, color="#172a3a"),
        ),
    )
    fig.update_xaxes(
        showgrid=True,
        gridcolor=CHART_GRID,
        gridwidth=1,
        zeroline=False,
        showline=True,
        linecolor=CHART_AXIS_LINE,
        ticks="outside",
        ticklen=4,
        tickcolor=CHART_AXIS_LINE,
        tickfont=dict(size=12, color="#54687A"),
        title_font=dict(size=12, color="#647482"),
        automargin=True,
    )
    fig.update_yaxes(
        showgrid=False,
        zeroline=False,
        showline=True,
        linecolor=CHART_AXIS_LINE,
        ticks="outside",
        ticklen=4,
        tickcolor=CHART_AXIS_LINE,
        tickfont=dict(size=12, color="#3B5063"),
        title_font=dict(size=12, color="#647482"),
        automargin=True,
    )
    return fig


def show_chart(fig: Any, **kwargs: Any) -> None:
    """Render a chart with the explicit light template, ignoring Streamlit theming."""
    st.plotly_chart(
        fig,
        use_container_width=True,
        theme=None,
        config={"displaylogo": False, "responsive": True},
        **kwargs,
    )


def quote_status(quote: Any, review_text: Any) -> str:
    q = str(quote).replace("\r\n", "\n")
    text = str(review_text).replace("\r\n", "\n")
    if not q or q == "Not mentioned":
        return "missing"
    return "verified" if q in text else "unverified"


def quote_verification_scan(frame: pd.DataFrame) -> tuple[int, int, int]:
    verified = 0
    unverified = 0
    missing = 0
    if "EvidenceQuote" not in frame.columns or "ReviewText" not in frame.columns:
        return 0, 0, len(frame)
    for quote, review_text in zip(frame["EvidenceQuote"], frame["ReviewText"]):
        status = quote_status(quote, review_text)
        if status == "verified":
            verified += 1
        elif status == "unverified":
            unverified += 1
        else:
            missing += 1
    return verified, unverified, missing


def completeness_scan(evidence: pd.DataFrame, aggregate: pd.DataFrame) -> dict[str, int]:
    evidence_required = [
        "ReviewID", "ReviewText", "Source", "Date", "Theme", "Subtheme",
        "Sentiment", "EvidenceQuote", "Confidence",
    ]
    aggregate_required = ["Theme", "Subtheme", "Mentions"]
    report: dict[str, int] = {}
    for column in evidence_required:
        if column in evidence.columns:
            report[f"Evidence missing {column}"] = int(
                evidence[column].fillna("").astype(str).str.strip().eq("").sum()
            )
    for column in aggregate_required:
        if column in aggregate.columns:
            report[f"Aggregate missing {column}"] = int(
                aggregate[column].fillna("").astype(str).str.strip().eq("").sum()
            )

    if "ReviewURL" in evidence.columns:
        urls = evidence["ReviewURL"].fillna("").astype(str).str.strip()
        report["Evidence missing ReviewURL"] = int(urls.eq("").sum())
        report["Evidence invalid populated ReviewURL"] = int(
            (urls.ne("") & ~urls.str.match(r"^https?://", case=False, na=False)).sum()
        )
    if "HumanReviewFlag" in evidence.columns:
        report["Evidence empty HumanReviewFlag"] = int(
            evidence["HumanReviewFlag"].fillna("").astype(str).str.strip().eq("").sum()
        )
    if "ReviewID" in evidence.columns:
        report["Duplicate ReviewID rows in current view"] = int(evidence["ReviewID"].duplicated().sum())
    if {"Theme", "Subtheme"}.issubset(aggregate.columns):
        report["Duplicate Theme/Subtheme rows in current view"] = int(
            aggregate.duplicated(subset=["Theme", "Subtheme"]).sum()
        )
    return report


if "use_live" not in st.session_state:
    st.session_state.use_live = False
if "live_error" not in st.session_state:
    st.session_state.live_error = ""
if "live_error_detail" not in st.session_state:
    st.session_state.live_error_detail = ""
if "last_success" not in st.session_state:
    st.session_state.last_success = None
if "live_just_refreshed" not in st.session_state:
    st.session_state.live_just_refreshed = False
if "live_success_message" not in st.session_state:
    st.session_state.live_success_message = ""

try:
    local_bundle = load_local_data()
except Exception as exc:
    st.error(f"Local fallback data could not be loaded: {type(exc).__name__}.")
    st.stop()


st.markdown("""
<style>
.stApp { background: #f4f2ec; color: #172a3a; }
[data-testid="stSidebar"] { background: #12283b; }
[data-testid="stSidebar"] * { color: #f5f3ed !important; }
.block-container { max-width: 1450px; padding-top: 1.6rem; }
.hero { background: #12283b; padding: 1.7rem 2rem; border-radius: 18px; color: #f6f2e9; margin-bottom: 1rem; }
.hero h1, .hero h1 * { color: #f6f2e9 !important; font-size: 2.15rem; margin: 0; letter-spacing: -0.04em; }
.hero p, .hero p * { color: #c9d4dd !important; margin: .5rem 0 0 0; font-size: 1rem; }
.kpi { background: #fff; border: 1px solid #e3e0d8; border-radius: 14px; padding: .95rem 1.1rem; min-height: 104px; }
.kpi .label { color: #647482; font-size: .8rem; text-transform: uppercase; letter-spacing: .07em; }
.kpi .value { color: #12283b; font-size: 1.7rem; font-weight: 700; margin-top: .3rem; line-height: 1.1; }
.kpi .sub { color: #667684; font-size: .8rem; margin-top: .2rem; }
.section-head { font-size: 1.3rem; font-weight: 700; color: #12283b; margin: .6rem 0 .2rem 0; }
.small-note { color: #6b7882; font-size: .83rem; }
.review-card { background: #fff; border: 1px solid #e5e1d8; border-left: 4px solid #d97742; border-radius: 12px; padding: 1rem 1.1rem; margin: .7rem 0; }
.review-text { color: #25394a; line-height: 1.55; }
.tag { display: inline-block; background: #e9eef2; color: #294459; border-radius: 20px; padding: .2rem .55rem; font-size: .75rem; margin: .15rem .2rem .15rem 0; }
.source-line { display: flex; flex-wrap: wrap; gap: .55rem; align-items: center; margin: .2rem 0 1rem 0; }
.source-pill { display: inline-block; border-radius: 20px; padding: .3rem .7rem; font-size: .78rem; font-weight: 600; }
.source-live { background: #e0f0e6; color: #1d5d3c; }
.source-local { background: #f3eadc; color: #7a4d22; }
.status-card { background: rgba(255,255,255,.08); border: 1px solid rgba(255,255,255,.16); border-radius: 12px; padding: .8rem .9rem; margin: .5rem 0 1rem 0; }
.status-label { font-size: .7rem; text-transform: uppercase; letter-spacing: .08em; opacity: .72; }
.status-value { font-size: .95rem; font-weight: 700; margin-top: .2rem; }
.status-sub { font-size: .82rem; color: #e0e8ee !important; opacity: 1 !important; margin-top: .2rem; line-height: 1.45; }
/* High-contrast defaults for native Streamlit alerts, widgets and charts. */
[data-testid="stAlert"] { border: 1px solid #aab8c4 !important; border-radius: 10px !important; }
[data-testid="stAlert"] p, [data-testid="stAlert"] div, [data-testid="stAlert"] span { color: #172a3a !important; opacity: 1 !important; }
[data-testid="stAlert"] a { color: #123f66 !important; text-decoration: underline !important; }
[data-testid="stAlert"][kind="info"] { background: #e5eef5 !important; }
[data-testid="stAlert"][kind="warning"] { background: #fff0d8 !important; }
[data-testid="stAlert"][kind="error"] { background: #fde7e5 !important; }
[data-testid="stAlert"][kind="success"] { background: #e4f2e8 !important; border: 1px solid #9bbfa8 !important; }
[data-testid="stSidebar"] [data-testid="stAlert"][kind="success"],
[data-testid="stAlert"][kind="success"] { background: #e4f2e8 !important; }
[data-testid="stSidebar"] [data-testid="stAlert"][kind="success"] *,
[data-testid="stAlert"][kind="success"] * { color: #0b1f2a !important; opacity: 1 !important; font-weight: 500 !important; }
/* Fallback for environments where Streamlit omits the kind attribute: keep sidebar
   alert text dark and fully opaque against the light alert backgrounds. */
[data-testid="stSidebar"] [data-testid="stAlert"] * { color: #0b1f2a !important; opacity: 1 !important; }
.stButton > button, .stDownloadButton > button { color: #ffffff !important; background: #244b68 !important; border: 1px solid #244b68 !important; }
.stButton > button:hover, .stDownloadButton > button:hover { color: #ffffff !important; background: #17364f !important; border-color: #17364f !important; }
[data-testid="stSidebar"] [data-testid="stCaptionContainer"], [data-testid="stSidebar"] small { color: #e0e8ee !important; opacity: 1 !important; }
[data-testid="stSidebar"] input, [data-testid="stSidebar"] textarea { color: #172a3a !important; background: #ffffff !important; }
[data-testid="stSidebar"] [data-baseweb="select"] div { color: #172a3a !important; }
[data-testid="stMetricLabel"] p, [data-testid="stMetricValue"] { color: #172a3a !important; }
*:focus-visible { outline: 2px solid #d97742 !important; outline-offset: 2px !important; }
.stMarkdown, .stMarkdown p, .stMarkdown li, [data-testid="stCaptionContainer"] { color: #263b4c; }
/* Keep refresh-success card text dark even though Streamlit strips inline color. */
.uc-success-card, .uc-success-card span, .uc-success-text { color:#0b1f2a !important; opacity:1 !important; }
/* Streamlit tab labels: dark slate when idle, coral accent when selected. */
.stTabs [data-baseweb="tab-list"] { gap: .3rem; border-bottom: 1px solid #e3e0d8; }
.stTabs [data-baseweb="tab"] { color: #33475b !important; padding: .55rem .85rem; }
.stTabs [data-baseweb="tab"] p { color: inherit !important; font-weight: 600; }
.stTabs [data-baseweb="tab"]:hover p { color: #8c3f2c !important; }
.stTabs [data-baseweb="tab"][aria-selected="true"] p { color: #b75235 !important; }
.stTabs [data-baseweb="tab-highlight"] { background-color: #b75235 !important; }
.stTabs [data-baseweb="tab-border"] { background-color: #e3e0d8 !important; }
/* Clean white chart surfaces on the cream page. */
[data-testid="stPlotlyChart"] { background: #ffffff; border: 1px solid #e8e4da; border-radius: 14px; padding: .35rem .5rem .1rem .5rem; }
[data-testid="stPlotlyChart"] .js-plotly-plot, [data-testid="stPlotlyChart"] .plot-container { background: #ffffff; border-radius: 12px; }
.js-plotly-plot .plotly .modebar { background: transparent !important; }
.js-plotly-plot .plotly .modebar-btn path { fill: #7b8b98 !important; }
.js-plotly-plot .plotly .gridlayer path { stroke: #eae7df !important; }
@media (max-width: 900px) {
  .block-container { padding-left: .8rem; padding-right: .8rem; }
  .hero { padding: 1.2rem 1.1rem; }
  .hero h1 { font-size: 1.55rem; }
  .kpi { min-height: 92px; padding: .8rem .85rem; }
  .kpi .value { font-size: 1.4rem; }
  .stTabs [data-baseweb="tab-list"] { flex-wrap: wrap !important; gap: .15rem; }
  .stTabs [data-baseweb="tab"] { flex: 0 0 auto; padding: .45rem .55rem; }
  .stTabs [data-baseweb="tab"] p { font-size: .82rem; }
  [data-testid="stPlotlyChart"] { padding: .2rem .2rem 0 .2rem; }
}
</style>
""", unsafe_allow_html=True)

st.sidebar.markdown("## Data source")
configured, config_message = google_configuration_status()

if st.sidebar.button(
    "Refresh from Google Sheets",
    type="primary",
    use_container_width=True,
    disabled=not configured,
):
    load_google_data.clear()
    st.session_state.use_live = True
    st.session_state.live_error = ""
    st.session_state.live_error_detail = ""
    st.session_state.live_just_refreshed = True
    st.session_state.live_success_message = ""
    st.rerun()

if st.session_state.use_live and st.sidebar.button(
    "Use local CSV fallback",
    use_container_width=True,
):
    st.session_state.use_live = False
    st.session_state.live_error = ""
    st.session_state.live_error_detail = ""
    st.session_state.live_just_refreshed = False
    st.session_state.live_success_message = ""
    st.rerun()

st.sidebar.caption(config_message)
st.sidebar.caption("Read-only access. The spreadsheet must be shared with the service-account email as Viewer.")

data_bundle = local_bundle
if st.session_state.use_live:
    try:
        data_bundle = load_google_data()
        st.session_state.last_success = data_bundle.fetched_at
        st.session_state.live_error = ""
        st.session_state.live_error_detail = ""
        # Always (re)establish the success message on a successful load so the
        # refresh-success card stays visible across reruns, even if the
        # live_just_refreshed flag was lost. Failed refreshes clear it below.
        st.session_state.live_success_message = (
            f"Live refresh successful: {format_time(data_bundle.fetched_at)}"
        )
        st.session_state.live_just_refreshed = False
    except Exception as exc:
        st.session_state.use_live = False
        st.session_state.live_error = friendly_google_error(exc)
        st.session_state.live_error_detail = f"{type(exc).__name__}: {str(exc)[:700]}"
        st.session_state.live_just_refreshed = False
        st.session_state.live_success_message = ""
        data_bundle = local_bundle

if st.session_state.live_success_message:
    # Single inline-styled success card (no separate st.success duplicate), so
    # the refresh-success timestamp stays visible in deployed environments.
    st.sidebar.markdown(
        f"<div class='uc-success-card' style='background:#E4F2E8;background:#e4f2e8;border:1px solid #9bbfa8;"
        f"border-radius:10px;padding:.6rem .8rem;margin:.4rem 0;opacity:1;'>"
        f"<span class='uc-success-text' style='color:#0B1F2A !important;color:#0b1f2a !important;font-weight:500;opacity:1 !important;'>"
        f"{st.session_state.live_success_message}</span></div>",
        unsafe_allow_html=True,
    )

if st.session_state.live_error:
    st.sidebar.error(st.session_state.live_error)
    with st.sidebar.expander("Technical error"):
        st.code(st.session_state.live_error_detail)

source_label = data_bundle.source
source_class = "source-live" if source_label.startswith("Google") else "source-local"
if data_bundle.fetched_at is not None:
    st.session_state.last_success = data_bundle.fetched_at
last_success = st.session_state.last_success
if source_label.startswith("Google"):
    source_note = f"Last successful live refresh: {format_time(last_success)}"
elif last_success is not None:
    source_note = f"Currently showing local CSV. Last successful live refresh: {format_time(last_success)}"
else:
    source_note = "Local CSV snapshot. Live refresh has not been used in this session."

st.sidebar.markdown(
    f"<div class='status-card'><div class='status-label'>Current data</div>"
    f"<div class='status-value'>{source_label}</div>"
    f"<div class='status-sub'>{source_note}</div></div>",
    unsafe_allow_html=True,
)
if data_bundle.sheet_row_counts:
    st.sidebar.caption(
        "Rows loaded — " + " · ".join(
            f"{tab}: {count:,}" for tab, count in data_bundle.sheet_row_counts.items()
        )
    )

evidence = data_bundle.evidence
aggregate = data_bundle.aggregate
bias = data_bundle.bias
legacy_bias = data_bundle.legacy_bias

if data_bundle.source.startswith("Google"):
    # Never mix old local workbook counts into a live output-tab view.
    valid_live = int((evidence["QualityStatus"] == "Valid").sum())
    incomplete_live = int((evidence["QualityStatus"] == "Incomplete").sum())
    excluded_live = int((evidence["QualityStatus"] == "Excluded").sum())
    metrics = pd.DataFrame([
        {"metric": "processed_snapshot_rows", "value": len(evidence)},
        {"metric": "processed_valid_rows", "value": valid_live},
        {"metric": "processed_incomplete_rows", "value": incomplete_live},
        {"metric": "processed_excluded_rows", "value": excluded_live},
        {"metric": "subtheme_groups", "value": len(aggregate)},
    ])
    data_sources = data_bundle.sources
else:
    metrics = data_bundle.metrics
    data_sources = data_bundle.sources

st.sidebar.markdown("## Research filters")
st.sidebar.caption(
    "Within one filter, selected values use OR. Different filters and the text search combine with AND. "
    "Filters apply to review-level views and charts; the corrected aggregate is always Valid-only."
)
quality_options = ["Valid", "Incomplete", "Excluded"]
selected_quality = st.sidebar.multiselect(
    "Evidence quality",
    quality_options,
    default=["Valid"],
    help=(
        "Valid = eligible customer feedback with an exact verbatim quote, canonical theme and supportable subtheme. "
        "Incomplete = eligible but the quote or subtheme evidence failed validation. "
        "Excluded = earnings-call or quick-service records."
    ),
)
st.sidebar.caption(
    "Default is Valid only. Incomplete records are kept for audit but not used in the corrected aggregate. "
    "Excluded records are outside the customer-feedback scope."
)

quality_filtered = (
    evidence[evidence["QualityStatus"].isin(selected_quality)].copy()
    if selected_quality
    else evidence.iloc[0:0].copy()
)
all_themes = sorted([x for x in quality_filtered["Theme"].dropna().unique() if x])
all_sources = sorted([x for x in quality_filtered["Source"].dropna().unique() if x])
all_sentiments = sorted([x for x in quality_filtered["Sentiment"].dropna().unique() if x])
themes = st.sidebar.multiselect("Theme", all_themes, default=[])
sources = st.sidebar.multiselect("Source", all_sources, default=[])
sentiments = st.sidebar.multiselect("Sentiment", all_sentiments, default=[])
try:
    ratings = sorted([int(x) for x in quality_filtered["RatingNum"].dropna().unique()])
except (TypeError, ValueError):
    ratings = []
selected_ratings = st.sidebar.multiselect("Store rating", ratings, default=[])
search_text = st.sidebar.text_input("Search original review text", placeholder="e.g. refund, price, technician…")

filtered = quality_filtered
if themes:
    filtered = filtered[filtered["Theme"].isin(themes)]
if sources:
    filtered = filtered[filtered["Source"].isin(sources)]
if sentiments:
    filtered = filtered[filtered["Sentiment"].isin(sentiments)]
if selected_ratings:
    filtered = filtered[filtered["RatingNum"].isin(selected_ratings)]
if search_text.strip():
    filtered = filtered[
        filtered["ReviewText"].str.contains(search_text.strip(), case=False, na=False, regex=False)
    ]

st.info("Public feedback is self-selected. Theme and repeat-booking fields are exploratory AI signals—not representative retention metrics or proof of causality.")

valid_analyses = bias_number(bias, "TotalAnalyzedReviews")
bias_negative = bias_number(bias, "NegativeReviews")
bias_positive = bias_number(bias, "PositiveReviews")
bias_neutral = bias_number(bias, "NeutralReviews")
valid_evidence = evidence[evidence["QualityStatus"] == "Valid"]
evidence_negative, evidence_positive, evidence_neutral = sentiment_counts(valid_evidence)

is_live_data = data_bundle.source.startswith("Google")
raw_collected = "—" if is_live_data else metric_display(metrics, "raw_total_records", "—")
eligible_raw = "—" if is_live_data else metric_display(metrics, "raw_eligible_customer_feedback_records", "—")
processed_snapshot = f"{len(evidence):,}"
valid_count = metric_display(metrics, "processed_valid_rows", f"{len(valid_evidence):,}")
incomplete_count = metric_display(
    metrics, "processed_incomplete_rows", f"{int((evidence['QualityStatus'] == 'Incomplete').sum()):,}"
)
excluded_count = metric_display(
    metrics, "processed_excluded_rows", f"{int((evidence['QualityStatus'] == 'Excluded').sum()):,}"
)
subtheme_groups = metric_display(metrics, "subtheme_groups", f"{len(aggregate):,}")
legacy_total = metric_text(metrics, "legacy_bias_total_analyzed_reviews", "not available")

# Processing-stage counts, derived per review from AnalysisMethod + QualityStatus.
method_series = evidence.get("AnalysisMethod", pd.Series("", index=evidence.index)).astype(str)
llm_mask = method_series.str.startswith("LLM")
secondary_mask = method_series.str.startswith("Secondary")
rule_mask = method_series.str.startswith("Deterministic")
valid_mask = evidence["QualityStatus"].eq("Valid")
llm_count = int(llm_mask.sum())
secondary_count = int(secondary_mask.sum())
rule_count = int(rule_mask.sum())
pending_count = int((~llm_mask & ~secondary_mask & ~rule_mask).sum())
initial_llm_total = llm_count + secondary_count
initial_llm_valid = int((llm_mask & valid_mask).sum())
initial_llm_incomplete = initial_llm_total - initial_llm_valid
secondary_valid = int((secondary_mask & valid_mask).sum())
secondary_incomplete = secondary_count - secondary_valid
rule_valid = int((rule_mask & valid_mask).sum())

eligible_total = len(evidence)
valid_total = int(valid_mask.sum())
theme_total = int(aggregate["Theme"].nunique()) if not aggregate.empty else 0
subtheme_total = int(len(aggregate))

st.markdown(
    "<div class='hero'><h1>AI-Powered Discovery Engine</h1>"
    "<p>Complete eligible review dataset processed through AI-assisted semantic analysis, structured "
    "classification, evidence validation and rule-based processing.</p></div>",
    unsafe_allow_html=True,
)
st.markdown(
    f"<div class='source-line'><span class='source-pill {source_class}'>{source_label}</span>"
    f"<span class='small-note'>{source_note}</span></div>",
    unsafe_allow_html=True,
)

cols = st.columns(4)
kpis = [
    ("Reviews analysed", f"{eligible_total:,}", "Eligible customer feedback in the final dataset"),
    ("Valid records", f"{valid_total:,}", "Passed evidence and taxonomy validation"),
    ("Customer themes", f"{theme_total:,}", "Valid-only theme taxonomy"),
    ("Subtheme groups", f"{subtheme_total:,}", "Valid-only corrected aggregate"),
]
for column, (label, value, sub) in zip(cols, kpis):
    column.markdown(
        f"<div class='kpi'><div class='label'>{label}</div><div class='value'>{value}</div>"
        f"<div class='sub'>{sub}</div></div>",
        unsafe_allow_html=True,
    )

st.caption(
    f"Processing mix: {initial_llm_total:,} reviews received individual LLM analysis "
    f"({initial_llm_valid:,} initially Valid, {initial_llm_incomplete:,} initially Incomplete). "
    f"All {secondary_count:,} flagged records then went through an AI-assisted secondary evidence review "
    f"({secondary_valid:,} corrected to Valid, {secondary_incomplete:,} still Incomplete). "
    f"The remaining {rule_count:,} reviews were classified by the deterministic rule-based pass and have not "
    f"received individual LLM analysis. Secondary review is not a new LLM analysis."
)
st.caption(
    "All figures are derived from the final integrated checkpoint (1,480 records, 0 parse failures, "
    "0 duplicates). The dashboard reads static local CSVs by default; live Google Sheets refresh is optional "
    "and only appears when read-only credentials are configured."
)

tab_overview, tab_themes, tab_repeat, tab_evidence, tab_quality = st.tabs(
    ["Overview", "Problem landscape", "Repeat-booking signals", "Voice of customer", "Method & evidence quality"]
)

with tab_overview:
    st.markdown("<div class='section-head'>Where the feedback concentrates</div>", unsafe_allow_html=True)
    st.caption(
        f"Theme counts below follow the sidebar filters and currently cover {len(filtered):,} reviews. "
        "The corrected aggregate in Problem landscape is always Valid-only and does not respond to filters."
    )
    st.markdown("<div class='section-head'>What is showing up in the feedback?</div>", unsafe_allow_html=True)
    left, right = st.columns([1.15, 1])
    with left:
        theme_counts = filtered["Theme"].value_counts().rename_axis("Theme").reset_index(name="Reviews")
        if not theme_counts.empty:
            fig = px.bar(
                theme_counts, x="Reviews", y="Theme", orientation="h", text="Reviews",
                title="Review-level theme distribution",
            )
            fig.update_traces(
                marker_color=CHART_COLORS["blue"], marker_line_width=0,
                textposition="outside", textfont=dict(size=12, color="#3B5063"), cliponaxis=False,
            )
            fig.update_layout(yaxis={"categoryorder": "total ascending"}, bargap=0.32)
            fig.update_yaxes(title_text="")
            show_chart(style_chart(fig, height=430))
        else:
            st.write("No reviews match the selected filters.")
    with right:
        src = filtered["Source"].value_counts().rename_axis("Source").reset_index(name="Reviews")
        if not src.empty:
            fig = px.pie(src, names="Source", values="Reviews", hole=.6, title="Source mix in current view")
            fig.update_traces(
                marker=dict(colors=CHART_SEQUENCE, line=dict(color="#FFFFFF", width=2)),
                textinfo="percent", textposition="inside",
                textfont=dict(size=12, color="#FFFFFF"),
                sort=True,
            )
            fig = style_chart(fig, height=430, show_legend=True)
            fig.update_xaxes(visible=False)
            fig.update_yaxes(visible=False)
            fig.update_layout(margin=dict(l=8, r=8, t=56, b=8))
            show_chart(fig)
        else:
            st.write("No reviews match the selected filters.")
    st.markdown("<div class='section-head'>Sentiment in the Evidence Log</div>", unsafe_allow_html=True)
    sent = filtered["Sentiment"].replace("", "Not specified").value_counts().rename_axis("Sentiment").reset_index(name="Reviews")
    if not sent.empty:
        sentiment_colors = {
            "Positive": CHART_COLORS["teal"],
            "Negative": CHART_COLORS["coral"],
            "Mixed": CHART_COLORS["sand"],
            "Neutral": CHART_COLORS["sand"],
            "Not specified": CHART_COLORS["slate"],
        }
        fig = px.bar(
            sent, x="Sentiment", y="Reviews", text="Reviews",
            title="Sentiment labels · filtered review rows",
            color="Sentiment", color_discrete_map=sentiment_colors,
        )
        fig.update_traces(
            marker_line_width=0, textposition="outside",
            textfont=dict(size=12, color="#3B5063"), cliponaxis=False,
        )
        fig.update_layout(bargap=0.42)
        fig.update_xaxes(title_text="")
        show_chart(style_chart(fig, height=330, show_legend=False))
    st.caption(
        f"Valid evidence sentiment: {evidence_negative} negative, {evidence_positive} positive and "
        f"{evidence_neutral} neutral across {len(valid_evidence)} valid records. "
        f"Corrected bias view: {bias_negative if bias_negative is not None else '—'} negative, "
        f"{bias_positive if bias_positive is not None else '—'} positive and "
        f"{bias_neutral if bias_neutral is not None else '—'} neutral across "
        f"{valid_analyses if valid_analyses is not None else '—'} valid records. "
        f"Legacy Bias_Analysis reports {legacy_total} valid analyses. "
        "The dashboard shows the difference rather than silently reconciling it."
    )

with tab_themes:
    st.markdown("<div class='section-head'>Explore recurring themes and subthemes</div>", unsafe_allow_html=True)
    st.caption(
        "The subtheme chart and aggregate table use the corrected Valid-only aggregate (eligible + verified quote + taxonomy/sentiment checks + analytic fields grounded in the review text + High/Medium evidence-derived confidence + no review flag) "
        "and do not respond to sidebar filters. Incomplete and Excluded records are not counted. "
        "Opportunity is not numerically scored: the current evidence does not independently establish "
        "90-day retention impact and customer-side addressability. Severity is a separate 0–4 problem-impact signal."
    )
    available_themes = sorted([x for x in aggregate["Theme"].dropna().unique() if x])
    if available_themes:
        chosen_theme = st.selectbox("Select a theme", available_themes)
        agg_view = aggregate[aggregate["Theme"] == chosen_theme].sort_values("Mentions", ascending=False)
        if not agg_view.empty:
            fig = px.bar(
                agg_view, x="Mentions", y="Subtheme", orientation="h", text="Mentions",
                title=f"Subthemes · {chosen_theme}",
            )
            fig.update_traces(
                marker_color=CHART_COLORS["blue"], marker_line_width=0,
                textposition="outside", textfont=dict(size=12, color="#3B5063"), cliponaxis=False,
            )
            fig.update_layout(yaxis={"categoryorder": "total ascending"}, bargap=0.32)
            fig.update_yaxes(title_text="")
            if int(agg_view["Mentions"].max()) <= 10:
                fig.update_xaxes(dtick=1, tickformat="d")
            show_chart(style_chart(fig, height=max(300, 40 * len(agg_view))))
            display_cols = [c for c in DISPLAY_AGGREGATE_COLUMNS if c in agg_view.columns]
            if display_cols:
                st.dataframe(agg_view[display_cols], use_container_width=True, hide_index=True)
        theme_reviews = filtered[filtered["Theme"] == chosen_theme] if "Theme" in filtered.columns else filtered.iloc[0:0]
        st.markdown(f"**Evidence Log records for this theme in current view: {len(theme_reviews)}**")
        if not theme_reviews.empty:
            theme_cols = [c for c in ["Subtheme", "QualityStatus", "Sentiment", "Rating", "Source", "Date", "RepeatBookingImpact"] if c in theme_reviews.columns]
            if theme_cols:
                st.dataframe(
                    theme_reviews[theme_cols]
                    .value_counts()
                    .reset_index(name="Records"),
                    use_container_width=True,
                    hide_index=True,
                )
    else:
        st.warning("No aggregate rows are available. Try a live refresh or check the local fallback CSV.")

with tab_repeat:
    st.markdown("<div class='section-head'>What do reviews signal about returning?</div>", unsafe_allow_html=True)
    st.caption(
        "Deterministic rule: explicit personal future/repeat booking = Positive; explicit personal stop/switch/uninstall "
        "or a clear negative future-reliance warning = Negative; both = Mixed; otherwise Unclear. LLM repeat labels are ignored. "
        "A warning is not verified churn. Absence of an explicit signal is not evidence of retention. The chart uses the "
        "current quality filter; default Valid only."
    )
    impacts = filtered["RepeatBookingImpact"].replace("", "Not specified").value_counts().rename_axis("Signal").reset_index(name="Reviews")
    if not impacts.empty:
        repeat_colors = {
            "Positive": CHART_COLORS["teal"],
            "Negative": CHART_COLORS["coral"],
            "Mixed": CHART_COLORS["sand"],
            "Unclear": CHART_COLORS["slate"],
            "Not specified": CHART_COLORS["slate"],
        }
        fig = px.bar(
            impacts, x="Reviews", y="Signal", orientation="h", text="Reviews",
            title="Deterministic repeat-booking signals · current view",
            color="Signal", color_discrete_map=repeat_colors,
        )
        fig.update_traces(
            marker_line_width=0, textposition="outside",
            textfont=dict(size=12, color="#3B5063"), cliponaxis=False,
        )
        fig.update_layout(yaxis={"categoryorder": "total ascending"}, bargap=0.36)
        fig.update_yaxes(title_text="")
        show_chart(style_chart(fig, height=350))
    st.caption(
        f"Valid evidence: {metric_display(metrics, 'repeat_positive_valid_rows', '0')} Positive, "
        f"{metric_display(metrics, 'repeat_negative_valid_rows', '0')} Negative, "
        f"{metric_display(metrics, 'repeat_mixed_valid_rows', '0')} Mixed, "
        f"{metric_display(metrics, 'repeat_unclear_valid_rows', '0')} Unclear. "
        "Most reviews do not state a clear personal return decision. Explicit warnings about future reliance are shown as "
        "stated risk, not as evidence that the reviewer actually churned."
    )

    def mentioned_count(col: str) -> int:
        vals = filtered[col].astype(str).str.strip()
        return int((vals.ne("") & vals.ne("Not mentioned")).sum())

    m1, m2, m3 = st.columns(3)
    m1.metric("Return booking reason mentioned", mentioned_count("RepeatBookingReason"))
    m2.metric("Non-return signal mentioned", mentioned_count("NonReturnSignal"))
    m3.metric("Alternative mentioned", mentioned_count("Alternative"))
    st.warning("The records do not contain verified booking histories or a reliable returner/non-returner cohort. These are deterministic signals extracted from customer-stated review text, not actual 90-day behaviour.")
    if "RepeatBookingImpact" in filtered.columns:
        candidates = filtered[filtered["RepeatBookingImpact"].isin(["Negative", "Mixed", "Positive"])].copy()
    else:
        candidates = filtered.iloc[0:0].copy()
    if not candidates.empty:
        st.markdown("**Reviews with a non-neutral/unclear booking-impact label**")
        candidate_cols = [c for c in ["Theme", "Subtheme", "QualityStatus", "RepeatBookingImpact", "RepeatBookingReason", "NonReturnSignal", "Alternative", "ReviewText"] if c in candidates.columns]
        if candidate_cols:
            st.dataframe(
                candidates[candidate_cols],
                use_container_width=True,
                hide_index=True,
            )
    st.markdown("**Field coverage (filtered reviews)**")
    coverage = []
    for column, label in [
        ("Trigger", "Service trigger"),
        ("Expectation", "Expectation"),
        ("Alternative", "Alternative"),
        ("UnmetNeed", "Unmet need"),
        ("SegmentContext", "Segment context"),
        ("RepeatBookingReason", "Return reason"),
        ("NonReturnSignal", "Non-return signal"),
    ]:
        coverage.append({"Field": label, "Records with information": mentioned_count(column), "Filtered records": len(filtered)})
    st.dataframe(pd.DataFrame(coverage), use_container_width=True, hide_index=True)

with tab_evidence:
    st.markdown("<div class='section-head'>Original customer voice</div>", unsafe_allow_html=True)
    st.caption(
        "Search and inspect original review text. Segment, QualityStatus and QuoteStatus are derived audit fields; "
        "repeat/severity/opportunity use the same deterministic Python rules as the corrected workflow. "
        "The raw ReviewText is the evidence. Quote text is not rewritten here."
    )
    max_rows = st.slider("Reviews to display", min_value=5, max_value=50, value=15, step=5)
    if "DateParsed" in filtered.columns:
        display = filtered.sort_values("DateParsed", ascending=False, na_position="last").head(max_rows)
    else:
        display = filtered.head(max_rows)
    st.caption(f"Showing {len(display)} of {len(filtered)} matching records.")
    if display.empty:
        st.info("No reviews match the current filters.")
    for _, row in display.iterrows():
        title = f"{row.get('Theme', '')} · {row.get('Subtheme', '')} · {row.get('Sentiment', '')}"
        with st.expander(title):
            st.markdown(f"**Source:** {row.get('Source', 'Unknown')} &nbsp; | &nbsp; **Date:** {row.get('Date', 'Not available')} &nbsp; | &nbsp; **Rating:** {row.get('Rating', 'Not available')}")
            st.markdown(
                f"**Segment:** {row.get('Segment', 'Customer feedback')} &nbsp; | &nbsp; "
                f"**Eligible:** {row.get('Eligible', '')} &nbsp; | &nbsp; "
                f"**Quality:** {row.get('QualityStatus', '')} &nbsp; | &nbsp; "
                f"**Quote:** {row.get('QuoteStatus', '')} &nbsp; | &nbsp; "
                f"**Analysis:** {row.get('AnalysisMethod', 'Method not recorded')} &nbsp; | &nbsp; "
                f"**Language:** {row.get('LanguageBucket', '')}"
            )
            st.markdown("**Original customer review text**")
            st.write(row.get("ReviewText", ""))

            quote = row.get("EvidenceQuote", "")
            quote_result = quote_status(quote, row.get("ReviewText", ""))
            if quote_result == "verified":
                st.markdown("**Verified verbatim excerpt**")
                st.info(quote)
            elif quote_result == "unverified":
                st.caption(
                    "An extracted EvidenceQuote exists for this row, but it is not an exact substring of ReviewText. "
                    "It is withheld from the verified-quote display."
                )
            else:
                st.caption("No verified verbatim quote is available for this review.")

            st.markdown("**Derived context — interpretations, not direct customer quotations**")
            st.write(f"Need: {row.get('CustomerNeed', 'Not mentioned')}")
            st.write(f"Expectation: {row.get('Expectation', 'Not mentioned')}")
            st.write(f"Trigger: {row.get('Trigger', 'Not mentioned')}")
            st.write(f"Repeat booking impact (deterministic): {row.get('RepeatBookingImpact', 'Unclear')}")
            st.write(f"Repeat reason: {row.get('RepeatBookingReason', 'Not mentioned')}")
            st.write(f"Non-return signal: {row.get('NonReturnSignal', 'Not mentioned')}")
            st.write(f"Alternative: {row.get('Alternative', 'Not mentioned')}")
            st.write(f"Unmet need: {row.get('UnmetNeed', 'Not mentioned')}")
            st.write(f"Severity (deterministic): {row.get('SeverityDerived', '')} of 4")
            opportunity_value = row.get("OpportunityDerived")
            try:
                opportunity_missing = pd.isna(opportunity_value)
            except (TypeError, ValueError):
                opportunity_missing = opportunity_value is None
            opportunity_label = "Not scored" if opportunity_missing else str(opportunity_value)
            st.write(f"Opportunity score: {opportunity_label}")
            legacy_rows = [
                {
                    "Field": label,
                    "Legacy LLM value": str(row.get(legacy, "")),
                    "Primary value": str(row.get(primary, "")),
                }
                for label, legacy, primary in [
                    ("Repeat booking impact", "RepeatBookingImpactLegacy", "RepeatBookingImpact"),
                    ("Repeat reason", "RepeatBookingReasonLegacy", "RepeatBookingReason"),
                    ("Non-return signal", "NonReturnSignalLegacy", "NonReturnSignal"),
                    ("Return behaviour", "ReturnBehaviourLegacy", "ReturnBehaviour"),
                    ("Opportunity score", "OpportunityScoreLegacy", "OpportunityScore"),
                    ("Confidence (legacy model label vs evidence-derived)", "ConfidenceLegacy", "Confidence"),
                ]
            ]
            legacy_rows = [item for item in legacy_rows if str(item["Legacy LLM value"]).strip()]
            if legacy_rows:
                st.markdown("**Legacy LLM fields vs deterministic fields**")
                st.dataframe(pd.DataFrame(legacy_rows), use_container_width=True, hide_index=True)
            url = row.get("ReviewURL", "")
            if url.startswith("http"):
                st.markdown(f"[Open source review]({url})")
            st.caption(
                f"Review ID: {row.get('ReviewID', '')} · Confidence (derived from validated evidence, not the model's label): {row.get('Confidence', 'Not available')} · "
                f"Opportunity score: {opportunity_label} · "
                f"Human review: {row.get('HumanReviewFlag', '') or 'not flagged'}"
            )
    download_columns = [col for col in evidence.columns if col not in ["DateParsed", "RatingNum", "OpportunityNum"]]
    st.download_button(
        "Download filtered evidence as CSV",
        filtered[download_columns].to_csv(index=False).encode("utf-8-sig"),
        "filtered_evidence.csv",
        "text/csv",
    )

with tab_quality:
    st.markdown("<div class='section-head'>Method & evidence quality</div>", unsafe_allow_html=True)
    st.write(
        f"The Discovery Engine processed {eligible_total:,} eligible reviews with two analysis methods. "
        f"{initial_llm_total:,} records received individual LLM analysis. {initial_llm_incomplete:,} of those were "
        "initially Incomplete and were re-examined in an AI-assisted secondary evidence review against "
        "deterministic evidence patterns. The remaining "
        f"{rule_count:,} records were classified by the documented deterministic rule-based pass and have not "
        "received individual LLM analysis. The dashboard presents one dataset with an explicit, per-record method label."
    )

    st.markdown("### Processing stages")
    stage_rows = [
        ("Original individual LLM analyses", initial_llm_total),
        ("Initially Valid", initial_llm_valid),
        ("Initially Incomplete", initial_llm_incomplete),
        ("Secondary evidence review of the flagged records", secondary_count),
        ("Corrected to Valid after secondary review", secondary_valid),
        ("Still Incomplete", secondary_incomplete),
        ("Final Valid records", valid_total),
        ("Rule-based records awaiting individual LLM analysis", rule_count),
        ("Total eligible reviews", eligible_total),
    ]
    st.dataframe(
        pd.DataFrame(stage_rows, columns=["Processing stage", "Records"]),
        use_container_width=True,
        hide_index=True,
    )

    st.markdown("### Analysis provenance")
    provenance_view = evidence.copy()
    # Provenance is a dashboard-only field that may be absent (for example in
    # live Google Sheets data, where it is not part of the sheet schema). Handle
    # its absence gracefully instead of raising KeyError.
    if "AnalysisModel" not in provenance_view.columns:
        provenance_view["AnalysisModel"] = ""
    if "AnalysisMethod" not in provenance_view.columns:
        provenance_view["AnalysisMethod"] = ""
    provenance_view["AnalysisModel"] = (
        provenance_view["AnalysisModel"].fillna("").astype(str).replace("", "Not recorded")
    )
    provenance_view["AnalysisMethod"] = (
        provenance_view["AnalysisMethod"].fillna("").astype(str).replace("", "Not recorded")
    )
    provenance_counts = (
        provenance_view.groupby(["AnalysisMethod", "AnalysisModel"], dropna=False)
        .size()
        .reset_index(name="Records")
        .sort_values(["AnalysisMethod", "Records"], ascending=[True, False])
    )
    provenance_counts["Share"] = (
        provenance_counts["Records"] / max(len(provenance_view), 1) * 100
    ).round(1).astype(str) + "%"
    provenance_display_cols = [c for c in ["AnalysisMethod", "AnalysisModel", "Records", "Share"] if c in provenance_counts.columns]
    if provenance_display_cols:
        st.dataframe(
            provenance_counts[provenance_display_cols],
            use_container_width=True,
            hide_index=True,
        )

    st.info(
        f"The {secondary_count:,} secondary-reviewed records are a subset of the {initial_llm_total:,} originally "
        f"LLM-analysed records; they are not an additional {secondary_count:,} LLM analyses. "
        f"{secondary_valid:,} were corrected to Valid and {secondary_incomplete:,} remain Incomplete. "
        f"The {rule_count:,} rule-based records have not received individual LLM analysis. "
        "Secondary review was AI-assisted against deterministic evidence patterns, not independent human adjudication. "
        "No record is described as an individual LLM analysis unless it actually received one."
    )
    st.caption(
        f"The {secondary_incomplete:,} unresolved records were not force-labelled: the available taxonomy did not support a "
        "sufficiently evidence-backed classification. Some contain serious allegations or unusual incidents, so their "
        "original evidence and uncertainty are preserved. They stay in the dataset and are excluded from Valid-only aggregates."
    )

    st.markdown("### Processing funnel")
    funnel_chart = build_funnel(metrics, evidence)
    if not funnel_chart.empty:
        fig = px.funnel(funnel_chart, x="Records", y="Stage", title="Raw collected → eligible → valid")
        fig.update_traces(
            marker=dict(color=[
                "#2F6690", "#357C8C", "#3E8E86", "#4F7F79", "#5E7466",
            ][: len(funnel_chart)]),
            texttemplate="%{x:,}",
            textfont=dict(size=12, color="#FFFFFF"),
            connector=dict(line=dict(color="#D9D5CB", width=1)),
        )
        fig.update_yaxes(title_text="")
        show_chart(style_chart(fig, height=360), key="quality_funnel")
    st.caption(
        (f"Live Evidence_Log contains {processed_snapshot} loaded rows. Raw workbook and eligible totals are not available from the live output tabs." if is_live_data else
         "Raw and eligible counts come from the offline workbook audit. Processed and valid counts come from the "
         f"final integrated checkpoint ({processed_snapshot} rows, {pending_count:,} without any analysis method label). "
         "This is not a live n8n execution.")
    )

    st.markdown("### Source coverage")
    if data_sources is not None and not data_sources.empty:
        source_columns = [
            column
            for column in [
                "source",
                "raw_records",
                "raw_share_pct",
                "processed_records",
                "eligible_records",
                "valid_records",
                "valid_share_pct",
            ]
            if column in data_sources.columns
        ]
        st.dataframe(data_sources[source_columns], use_container_width=True, hide_index=True)
        st.caption(
            ("Live source coverage is derived from the currently loaded Evidence_Log output rows." if is_live_data else
             "Raw counts cover the full 1,611-row workbook audit. Processed/eligible/valid counts cover the "
             f"{len(evidence):,}-row analysis reconciliation rendered from the recovered checkpoint.")
        )
    else:
        st.info("Source coverage is unavailable in this dataset.")

    st.markdown("### Bias: corrected vs legacy")
    st.write(
        f"Corrected Valid-only view: {bias_negative if bias_negative is not None else '—'} negative, "
        f"{bias_positive if bias_positive is not None else '—'} positive, "
        f"{bias_neutral if bias_neutral is not None else '—'} neutral across "
        f"{valid_analyses if valid_analyses is not None else '—'} valid records."
    )
    st.write(f"Legacy Bias_Analysis reports {legacy_total} valid analyses.")
    if legacy_bias is not None and not legacy_bias.empty:
        legacy_negative = bias_number(legacy_bias, "NegativeReviews")
        legacy_positive = bias_number(legacy_bias, "PositiveReviews")
        legacy_neutral = bias_number(legacy_bias, "NeutralReviews")
        st.write(
            f"Legacy sheet counts: {legacy_negative if legacy_negative is not None else '—'} negative, "
            f"{legacy_positive if legacy_positive is not None else '—'} positive, "
            f"{legacy_neutral if legacy_neutral is not None else '—'} neutral."
        )
    st.warning(
        "The corrected denominator is stricter: it requires eligible customer feedback plus an exact verbatim quote. "
        "The legacy sheet is not silently reconciled. The negative share is the sentiment mix of a self-selected "
        "public-review sample—not a measure of overall Urban Company customer satisfaction."
    )
    distribution_text = bias_text(bias, "SentimentDistribution")
    if distribution_text:
        st.write(distribution_text)
    observation_text = bias_text(bias, "BiasObservation")
    if observation_text:
        st.info(observation_text)
    validation_text = bias_text(bias, "ValidationMethod")
    if validation_text:
        st.caption(f"Validation method from Bias_Analysis: {validation_text}")

    evidence_replace, evidence_repeat, evidence_artifact_rows = artifact_scan(evidence, exclude=("ReviewText",))
    aggregate_replace, aggregate_repeat, aggregate_artifact_rows = artifact_scan(aggregate)
    if evidence_replace or evidence_repeat or aggregate_replace or aggregate_repeat:
        st.warning(
            f"Artifact scan found {evidence_replace} exact REPLACE cell(s) and {evidence_repeat} "
            f"REPEAT:-prefixed cell(s) across {evidence_artifact_rows} evidence row(s); "
            f"{aggregate_replace} REPLACE cell(s) and {aggregate_repeat} REPEAT:-prefixed cell(s) "
            f"across {aggregate_artifact_rows} aggregate row(s). The dashboard flags these values "
            "but does not rewrite the underlying data."
        )

    verified_quotes, unverified_quotes, missing_quotes = quote_verification_scan(evidence)
    st.markdown("### Quote integrity")
    st.write(
        f"{verified_quotes:,} verified · {unverified_quotes:,} unverified · "
        f"{missing_quotes:,} missing across {len(evidence):,} processed rows."
    )
    st.caption(
        "Only verified quotes are eligible for Valid status and aggregate SampleQuotes. Incomplete rows retain "
        "unverified legacy quotes for audit; the Evidence tab withholds them from the verified-quote display."
    )

    completeness = completeness_scan(evidence, aggregate)
    st.markdown("### Field completeness")
    st.caption(
        "These counts describe the currently displayed data. Missing ReviewURL is allowed where a source link was unavailable; "
        "invalid populated ReviewURL is a data-quality issue. HumanReviewFlag is populated for Incomplete and Excluded "
        "derived rows; the legacy snapshot did not carry this flag."
    )
    st.dataframe(
        pd.DataFrame(
            [{"Check": name, "Count": count} for name, count in completeness.items()]
        ),
        use_container_width=True,
        hide_index=True,
    )

    st.markdown("### Known data-quality caveats")
    caveats = [
        "Analytic fields (need, expectation, trigger, pain point, experience, unmet need, alternative, segment) are kept only when supported by the review text; "
        "unsupported values are replaced with 'Not mentioned'. Confidence is derived from validated evidence, not taken from the model. "
        "Return-behaviour entries are customer-reported statements, never transaction-verified bookings.",
        (f"Live Evidence_Log view: {processed_snapshot} rows; valid {valid_count}. Raw workbook and eligible totals are not included in the live output tabs." if is_live_data else
         f"Raw workbook: {raw_collected} rows; eligible input {eligible_raw}; {initial_llm_total:,} individual LLM analyses "
         f"({initial_llm_valid:,} initially Valid, {initial_llm_incomplete:,} Incomplete); "
         f"{secondary_count:,} AI-assisted secondary evidence reviews ({secondary_valid:,} corrected to Valid, "
         f"{secondary_incomplete:,} still Incomplete); {rule_count:,} deterministic rule-based records; final valid {valid_count}. "
         f"The {rule_count:,} rule-based records are coarse classifications, not LLM analyses; every record is labelled "
         "per review in dashboard_provenance.csv."),
        f"Analysis coverage: {initial_llm_total:,} of {eligible_total:,} reviews received individual LLM analysis. "
        f"The {secondary_count:,} secondary reviews are a subset of those {initial_llm_total:,} and are not new LLM analyses. "
        f"All {eligible_total:,} reviews were processed, but only {rule_count:,} rely on the rule-based pass alone.",
        f"Incomplete = {incomplete_count} eligible records with unverified/missing quotes or analytic fields not supported by the review text; "
        f"Excluded = {excluded_count} earnings-call/quick-service records. Both are retained for audit but "
        "excluded from the corrected aggregate.",
        f"Legacy Bias_Analysis reports {legacy_total} valid analyses; corrected Valid-only view is "
        f"{valid_analyses if valid_analyses is not None else 'not available'}. The difference is not silently reconciled.",
        "Offline raw audit found 0 duplicate ReviewIDs. 63 rows / 38 extra exact-text+source+date repeats are "
        "distinct review IDs/users and are not auto-deduplicated by ID.",
        "Language audit: 0 non-ASCII letters, 0 Devanagari, 0 other non-Latin script; 176 non-ASCII any "
        "(title+review); Hinglish heuristic 8. Do not claim broad Hinglish or Indian-language coverage.",
        "The quick-service exclusion (Insta Help / Insta Maid / Insta Active) is regex-based on Title + Review "
        "and removes 129 raw records; review-only matching removes 125.",
        f"Subtheme fragmentation is reduced by aliases but not eliminated; the corrected aggregate has {subtheme_total} subtheme groups across {theme_total} themes after bounded taxonomy reconciliation.",
        "Deterministic repeat/severity/opportunity rules are conservative triage signals, not validated "
        "prioritization. LLM repeat/severity fields are ignored.",
        "Public review data overrepresents people motivated to post; silent churn and non-reviewers are missing.",
        "Reviews do not verify actual 90-day booking behaviour or causality.",
        "City, household type, acquisition source and customer returner status are not consistently available.",
        "Live Google Sheets reads deduplicate Evidence_Log by ReviewID, keeping the last occurrence. "
        "Analysis_Results is schema-checked for diagnostics but the dashboard recomputes aggregates from evidence. "
        "If the sheet contains multiple workflow runs without run identifiers, "
        "this is a best-effort latest view, not a guaranteed single-run snapshot.",
    ]
    if evidence_replace or evidence_repeat or aggregate_replace or aggregate_repeat:
        caveats.append(
            "The current review data contains placeholder or prefix artifacts. The dashboard flags them but does not rewrite the underlying evidence."
        )
    if unverified_quotes or missing_quotes:
        caveats.append(
            f"Quote integrity: {verified_quotes:,} of {len(evidence):,} EvidenceQuote values are exact substrings of ReviewText; "
            f"{unverified_quotes:,} are not and {missing_quotes:,} are missing or marked Not mentioned. Verify quotations against ReviewText before publication."
        )
    st.markdown("\n".join(f"- {item}" for item in caveats))

    st.markdown("### Validation approach")
    st.markdown(
        "1. Trace theme claims back to original review text.\n"
        "2. Verify quotations using ReviewText, not aggregate SampleQuotes.\n"
        "3. Cross-check emerging hypotheses with survey/interview data.\n"
        "4. Use actual booking data for 90-day return validation if it becomes available.\n"
        "5. Carry missing coverage forward as explicit research questions rather than fill gaps with assumptions."
    )
    st.markdown("### What this engine is designed to do")
    st.write("Identify, organize, quantify where possible, compare and explore potential opportunity areas from public customer feedback. It is a discovery aid—not a retention measurement or causal-analysis system.")

st.markdown("---")
st.caption("Urban Company Customer Discovery Engine · NextLeap PM project · Exploratory evidence, not representative customer metrics")
