"""Deterministic Part 1 rules shared by the offline data build and tests.

These rules intentionally mirror the n8n Code nodes in
``discovery-engine/workflows/src``. They do not call an LLM and never invent
evidence. When the text does not support a field, the field is "Not mentioned"
or "Unclear".
"""

from __future__ import annotations

import hashlib
import re
from typing import Any

THEME_ALIASES = {
    "pricing": "Pricing & Transparency",
    "pricing & transparency": "Pricing & Transparency",
    "pricing and transparency": "Pricing & Transparency",
    "price": "Pricing & Transparency",
    "billing": "Pricing & Transparency",
    "payments": "Pricing & Transparency",
    "booking": "Booking & Availability",
    "availability": "Booking & Availability",
    "booking & availability": "Booking & Availability",
    "scheduling": "Booking & Availability",
    "service experience": "Service Experience",
    "service quality": "Service Experience",
    "service": "Service Experience",
    "professional quality": "Professional Quality",
    "professional": "Professional Quality",
    "customer support": "Customer Support",
    "customer service": "Customer Support",
    "customer care": "Customer Support",
    "support": "Customer Support",
    "app & technology": "App & Technology",
    "app": "App & Technology",
    "technology": "App & Technology",
    "trust & safety": "Trust & Safety",
    "safety": "Trust & Safety",
    "trust": "Trust & Safety",
    "convenience": "Convenience",
    "other": "Other",
}

SUBTHEME_ALIASES = {
    "unexpected charge": "Unexpected Charges",
    "unexpected charges": "Unexpected Charges",
    "extra charge": "Unexpected Charges",
    "extra charges": "Unexpected Charges",
    "additional charge": "Unexpected Charges",
    "additional charges": "Unexpected Charges",
    "hidden charge": "Unexpected Charges",
    "hidden charges": "Unexpected Charges",
    "overcharge": "Unexpected Charges",
    "overcharging": "Unexpected Charges",
    "price increase": "Price Increase",
    "price increases": "Price Increase",
    "price hike": "Price Increase",
    "increased price": "Price Increase",
    "subscription renewal": "Subscription Renewal",
    "renewal pricing": "Subscription Renewal",
    "unresolved repair": "Unresolved Repair",
    "unresolved repairs": "Unresolved Repair",
    "not fixed": "Unresolved Repair",
    "booking cancellation": "Booking Cancellation",
    "bookings cancelled": "Booking Cancellation",
    "cancellation": "Booking Cancellation",
    "cancelled booking": "Booking Cancellation",
    "assigned help no-show": "Professional No-Show",
    "assigned help no show": "Professional No-Show",
    "professional no-show": "Professional No-Show",
    "professional no show": "Professional No-Show",
    "technician no-show": "Professional No-Show",
    "technician no show": "Professional No-Show",
    "no show": "Professional No-Show",
    "no-show": "Professional No-Show",
    "late arrival": "Late Arrival",
    "poor work quality": "Poor Work Quality",
    "work quality": "Poor Work Quality",
    "poor quality": "Poor Work Quality",
    "incomplete work": "Incomplete Work",
    "refund refused": "Refund Refused",
    "refund not provided": "Refund Refused",
    "refund issue": "Refund Refused",
    "poor support handling": "Poor Support Handling",
    "support handling": "Poor Support Handling",
    "poor customer support": "Poor Support Handling",
    "rude behaviour": "Rude Behaviour",
    "rude behavior": "Rude Behaviour",
    "unprofessional behaviour": "Unprofessional Behaviour",
    "unprofessional behavior": "Unprofessional Behaviour",
    "property damage": "Property Damage",
    "damaged property": "Property Damage",
    "app malfunction": "App Malfunction",
    "app not working": "App Malfunction",
    "app crash": "App Malfunction",
    "ease of use": "Ease of Use",
    "transparent pricing": "Transparent Pricing",
    "unresolved service": "Unresolved Service",
    "unresolved service failure": "Unresolved Service",
    "unresolved issue": "Unresolved Service",
    "unresolved communication issue": "Unresolved Service",
    "poor customer service": "Poor Support Handling",
    "slow and unresponsive customer support": "Poor Support Handling",
    "refusal of support": "Poor Support Handling",
    "dynamic platform charges": "Unexpected Charges",
    "untrained staff": "Unprofessional Behaviour",
    "unexpected functionality failure": "App Malfunction",
    "praise for the specific support representative": "Support Praise",
    "refund not processed": "Refund Delay",
    "refund delay": "Refund Delay",
    "price complaint": "Price Complaint",
    "pricing complaint": "Price Complaint",
    "booking cancelled": "Booking Cancellation",
    "ai agent misunderstanding": "AI Agent Misunderstanding",
    "unresolved complaints": "Unresolved Complaints",
    "unresolved customer support": "Unresolved Customer Support",
    "unresolved issues with support staff": "Unresolved Issues with Support Staff",
}

_THEME_ENTRIES = sorted(THEME_ALIASES.items(), key=lambda item: len(item[0]), reverse=True)
_SUBTHEME_ENTRIES = sorted(SUBTHEME_ALIASES.items(), key=lambda item: len(item[0]), reverse=True)

_STOPWORDS = {
    "the", "and", "for", "with", "that", "this", "from", "have", "has", "had", "was",
    "were", "are", "but", "not", "you", "your", "they", "their", "them", "she", "her",
    "him", "his", "its", "our", "ours", "about", "after", "before", "when", "then",
    "than", "into", "over", "under", "again", "also", "very", "just", "can", "could",
    "would", "should", "will", "shall", "may", "might", "must", "been", "being",
    "does", "did", "doing", "there", "here", "what", "which", "who", "whom", "why",
    "how", "all", "any", "both", "each", "few", "more", "most", "other", "some",
    "such", "only", "own", "same", "too", "now", "out", "off", "up", "down", "on",
    "in", "at", "to", "of", "a", "an", "is", "it", "as", "by", "or", "if", "be",
    "do", "so", "we", "i", "me", "my", "us", "he", "she",
}

_OTHER_SUBJECT = (
    r"(?:(?!\b(?:they|he|she|customer|customers|people|someone|professionals?|technicians?)\b)[^.!?;])"
)

_POSITIVE_PATTERNS = [
    re.compile(
        r"\b(?:i|we)\b" + _OTHER_SUBJECT + r"{0,40}\b(?:will|would|'ll|shall|am going to|are going to|plan to|intend to)\b"
        + _OTHER_SUBJECT + r"{0,40}\b(?:book|rebook|use|order|hire|continue|renew|subscribe)\b[^.!?;]{0,30}\bagain\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(?:i|we)\b" + _OTHER_SUBJECT + r"{0,50}\b(?:booked|used|ordered|renewed|subscribed)\b[^.!?;]{0,20}\b(?:again|twice|multiple times|several times)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(?:i|we)\b" + _OTHER_SUBJECT + r"{0,40}\b(?:will|would|'ll)\b[^.!?;]{0,40}\b(?:continue|keep)\b[^.!?;]{0,40}\b(?:using|booking|with)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\bnext time\b[^.!?;]{0,40}\b(?:i|we)\b[^.!?;]{0,40}\b(?:will|would|'ll)\b[^.!?;]{0,40}\b(?:book|use|order)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(?:i|we)\b" + _OTHER_SUBJECT + r"{0,60}\b(?:definitely|surely|certainly)\b[^.!?;]{0,30}\b(?:book|use|order)\b[^.!?;]{0,20}\bagain\b",
        re.IGNORECASE,
    ),
]

_NEGATIVE_PATTERNS = [
    # Explicit personal decision not to continue with this provider/service.
    re.compile(
        r"\b(?:i|we)\b[^.!?;]{0,45}\b(?:will never|never|won't|will not|would not|wouldn't|no longer|stopped|stop|quit|avoid)\b"
        r"[^.!?;]{0,45}\b(?:book|rebook|use|hire|order|renew|subscribe)\b"
        r"[^.!?;]{0,35}\b(?:again|urban company|urbanclap|this app|the app|this service|them)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(?:i|we)\b[^.!?;]{0,35}\b(?:uninstalled|deleted)\b[^.!?;]{0,25}\b(?:urban company|urbanclap|app|application)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(?:i|we)\b[^.!?;]{0,45}\b(?:switched|moved|went)\b[^.!?;]{0,25}\bto\b[^.!?;]{1,45}\b(?:instead|rather than|other provider|another app|local provider|competitor)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(?:i|we)\b[^.!?;]{0,25}\b(?:done with|had enough of|tired of)\s+(?:urban company|urbanclap|the app|this service|their service)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\bif this happens again\b[^.!?;]{0,25}\b(?:i|we)\b[^.!?;]{0,20}\b(?:stop|quit|avoid)\b[^.!?;]{0,20}\b(?:using|booking|with)\b",
        re.IGNORECASE,
    ),

]

_FIRST_PERSON = re.compile(r"\b(?:i|we|my|me|us|our)\b", re.IGNORECASE)
_EXPLICIT_RELIANCE_RISK = re.compile(r"\b(?:do not|don.t) rely on urban company\b[^.!?;]{0,80}\b(?:service|booking|help)\b[^.!?;]{0,30}\burgent(?:ly)?\b", re.IGNORECASE)

_SEVERITY_5 = re.compile(
    r"\b(?:injur(?:y|ed|ies)?|burn(?:ed|s|ing)?|electric(?:al)? shock|electrocut(?:ed|ion)?|caught fire|on fire|fire broke out|theft|stolen|stole|property damage|damaged (?:my|the) (?:property|home|house|wall|floor|furniture)|assault(?:ed)?|physical (?:attack|assault)|unsafe|safety hazard|health hazard)\b",
    re.IGNORECASE,
)
_SEVERITY_5_MEDICAL = re.compile(
    r"\b(?:doctor|doctors|physio|physiotherapist|hospital)\b", re.IGNORECASE
)
_SEVERITY_5_PAIN = re.compile(
    r"\b(?:pain|injur|burn|wound|neck|back|skin|bleed|massage|wax)\b", re.IGNORECASE
)
_SEVERITY_4_REPEAT = re.compile(
    r"\b(?:twice|again and again|multiple times|repeatedly|second time|third time|fourth time|\d+(?:st|nd|rd|th) time)\b",
    re.IGNORECASE,
)
_SEVERITY_4_REPEAT_CONTEXT = re.compile(
    r"\b(?:happened|occurred|failed|cancelled|canceled|no[- ]?show|issue|problem|complain|same)\b",
    re.IGNORECASE,
)
_SEVERITY_4_UNRESOLVED = re.compile(
    r"\b(?:unresolved|not (?:fixed|resolved|solved)|still (?:not|hasn'?t|has not|isn'?t|remains?)|remains? unresolved|problem (?:remains|persists)|wasn'?t (?:fixed|resolved|solved))\b",
    re.IGNORECASE,
)
_SEVERITY_4_FOLLOWUP = re.compile(
    r"\b(?:follow[- ]?up|revisit(?:ed)?|complaint|complained|contacted|escalat(?:ed|ion)?|technician (?:came|visited|revisited)|contacted (?:them|support|care) again|called (?:them|support|care) again)\b",
    re.IGNORECASE,
)
_SEVERITY_4_PAYMENT = re.compile(r"\b(?:paid|payment|amount|money)\b", re.IGNORECASE)
_SEVERITY_4_REFUND = re.compile(r"\brefund\b", re.IGNORECASE)
_SEVERITY_4_REFUSED = re.compile(
    r"\b(?:refused|not possible|wasn'?t possible|isn'?t possible|not provided|not given|denied|no refund|can'?t|cannot|won'?t)\b",
    re.IGNORECASE,
)
_SEVERITY_3 = [
    re.compile(
        r"\b(?:no[- ]?show|did not (?:show|turn up)|didn'?t (?:show|turn up)|never (?:showed|turned up)|not (?:show|turn up))\b",
        re.IGNORECASE,
    ),
    re.compile(r"\b(?:they|company|urban company|professional|technician|provider|booking|appointment)\b[^.!?;]{0,30}\b(?:cancel|cancelled|canceled|cancellation)\b", re.IGNORECASE),
    re.compile(
        r"\b(?:unexpected charge|extra charge|additional charge|cancellation fees?|overcharg\w*|hidden charges?|"
        r"(?:fee|charge|cost)s? (?:are|were|is|was) hidden|charged more than (?:quoted|expected)|"
        r"price (?:increase|hike|rise) (?:was |is |felt |seems )?(?:without notice|without informing|without telling|unfair|unreasonable)|"
        r"(?:prices?|price) (?:increased|went up|hiked|has gone up) (?:without notice|without informing|without telling)|"
        r"increased the price without (?:notice|informing|telling)|price(?:s)? (?:is|are|was|were) (?:too high|unfair|unreasonable|excessive))\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(?:(?:random|pending|surprise|undisclosed|hidden)\s+(?:pending\s+)?charges?|"
        r"(?:charges?[^.!?;]{0,20}(?:are|were|is|was|added|applied|levied)[^.!?;]{0,40}(?:random|pending|hidden|unexpected))|"
        r"(?:increased|hiked|raised)\s+(?:the\s+)?price\b[^;]{0,220}\b"
        r"(?:not\s+(?:what\s+)?(?:i|we)\s+(?:had\s+)?expected|unfair|unreasonable|cannot|can't|market standard))\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(?:unresolved|not fixed|not resolved|not solved|still not (?:fixed|resolved|working)|poor (?:service|quality|work)|bad (?:service|experience)|worst|terrible|horrible|rude|unprofessional|untrained|incomplete work|left dirty|not clean|remain(?:s|ed)? dirty|damaged|broke(?:n)?|refused|did not (?:complete|do)|didn'?t (?:complete|do))\b",
        re.IGNORECASE,
    ),
]
_SEVERITY_2 = re.compile(
    r"\b(?:late|delayed?|wait(?:ed|ing)?|slow|disappoint(?:ed|ing)?|frustrat(?:ed|ing)?|inconvenien(?:t|ce)?|rushed|careless|sloppy)\b",
    re.IGNORECASE,
)
_SEVERITY_1 = re.compile(
    r"\b(?:slight|minor|small issue|not great|could be better|average)\b",
    re.IGNORECASE,
)
_SUGGESTION = re.compile(
    r"\b(?:should|suggest(?:ion|ed)?|would be better|please|need to (?:improve|fix|change)|must (?:improve|fix)|make sure|improve|hope (?:you|they|the company))\b",
    re.IGNORECASE,
)
_LABEL = re.compile(
    r"^(mentions|actual|customer-reported past|customer-reported|intention|return behaviour|return behavior|return reason|non-return signal|customer suggests|the reviewer says)\s*:\s*",
    re.IGNORECASE,
)
_EARNINGS_CALL = re.compile(r"earnings?\s*call|investor\s*call|transcript", re.IGNORECASE)
_QUICK_SERVICE = re.compile(r"insta\s*-?\s*(?:help|maid|active)", re.IGNORECASE)
_REVIEW_ID_PARAM = re.compile(r"[?&]reviewId=([^&]+)", re.IGNORECASE)
_REVIEW_PATH = re.compile(r"/reviews/([^/?#]+)", re.IGNORECASE)


def norm_text(value: Any) -> str:
    return re.sub(r"\s+", " ", str(value if value is not None else "")).strip()


def norm_key(value: Any) -> str:
    return norm_text(value).lower()


def normalise_apostrophes(value: Any) -> str:
    return re.sub(r"[\u2018\u2019\ufffd]", "'", str(value if value is not None else ""))


def is_artifact(value: Any) -> bool:
    text = str(value if value is not None else "")
    return bool(re.match(r"^\s*REPLACE\s*$", text, re.IGNORECASE)) or bool(
        re.match(r"^\s*REPEAT:", text, re.IGNORECASE)
    )


def phrase_in(text: Any, phrase: str) -> bool:
    haystack = norm_key(text)
    needle = norm_key(phrase)
    if not haystack or not needle:
        return False
    pattern = re.compile(r"(^|[^a-z0-9])" + re.escape(needle) + r"([^a-z0-9]|$)", re.IGNORECASE)
    return bool(pattern.search(haystack))


def _map_lookup(entries: list[tuple[str, str]], value: Any) -> str:
    for alias, canonical in entries:
        if phrase_in(value, alias):
            return canonical
    return ""


def normalize_theme(value: Any) -> str:
    if is_artifact(value):
        return "Not mentioned"
    text = norm_text(value)
    if not text:
        return "Not mentioned"
    return _map_lookup(_THEME_ENTRIES, text) or text


def normalize_subtheme(value: Any) -> str:
    if is_artifact(value):
        return "Not mentioned"
    text = norm_text(value)
    if not text or norm_key(text) == "not mentioned":
        return "Not mentioned"
    return _map_lookup(_SUBTHEME_ENTRIES, text) or text




_SUBTHEME_THEME = {
    "Unexpected Charges": "Pricing & Transparency", "Price Increase": "Pricing & Transparency",
    "Subscription Renewal": "Pricing & Transparency", "Transparent Pricing": "Pricing & Transparency",
    "Price Complaint": "Pricing & Transparency", "Unexpected Charges": "Pricing & Transparency",
    "Booking Cancellation": "Booking & Availability", "Late Arrival": "Booking & Availability",
    "Professional No-Show": "Booking & Availability", "Poor Work Quality": "Service Experience",
    "Incomplete Work": "Service Experience", "Unprofessional Behaviour": "Professional Quality",
    "Rude Behaviour": "Professional Quality", "Unresolved Repair": "Service Experience",
    "Unresolved Service": "Service Experience", "Poor Support Handling": "Customer Support",
    "Support Praise": "Customer Support", "Refund Refused": "Customer Support", "Refund Delay": "Customer Support",
    "App Malfunction": "App & Technology", "Ease of Use": "Convenience",
    "Property Damage": "Trust & Safety", "Fraud": "Trust & Safety",
    "AI Agent Misunderstanding": "Customer Support", "Unresolved Complaints": "Customer Support",
    "Unresolved Customer Support": "Customer Support", "Unresolved Issues with Support Staff": "Customer Support",
}

_UNRESOLVED_REPAIR_CONTEXT = re.compile(
    r"\b(?:repair|repaired|revisit|fridge|refrigerator|appliance)\b[^;]{0,220}"
    r"\b(?:unresolved|not fixed|not resolved|problem (?:remains|persists|resurfac(?:e|es|ed|ing)|(?:comes?|came) back|keeps coming back|reappear(?:s|ed)?|recur(?:s|red)?)|issue (?:remains|persists)|"
    r"no further visit|repair failed|failed again)\b|"
    r"\b(?:unresolved|not fixed|not resolved|problem (?:remains|persists|resurfac(?:e|es|ed|ing)|(?:comes?|came) back|keeps coming back|reappear(?:s|ed)?|recur(?:s|red)?)|issue (?:remains|persists))\b[^;]{0,220}"
    r"\b(?:repair|repaired|revisit|fridge|refrigerator|appliance)\b",
    re.IGNORECASE,
)
_SUPPORT_SUBTHEMES = {"Poor Support Handling", "Support Refusal", "Customer Support"}


def reconcile_theme_subtheme(
    theme: Any, subtheme: Any, review_text: Any = ""
) -> tuple[str, str, bool]:
    canonical_theme = normalize_theme(theme)
    canonical_subtheme = normalize_subtheme(subtheme)
    if (
        _UNRESOLVED_REPAIR_CONTEXT.search(norm_text(review_text))
        and (
            canonical_theme == "Customer Support"
            or canonical_subtheme in _SUPPORT_SUBTHEMES
            # Repair recurrence outranks a cancellation label the review text does not support.
            or (
                canonical_theme == "Booking & Availability"
                and canonical_subtheme == "Booking Cancellation"
                and "cancel" not in norm_text(review_text).lower()
            )
        )
    ):
        return "Service Experience", "Unresolved Repair", canonical_theme != "Service Experience" or canonical_subtheme != "Unresolved Repair"
    expected_theme = _SUBTHEME_THEME.get(canonical_subtheme)
    if expected_theme:
        return expected_theme, canonical_subtheme, canonical_theme != expected_theme
    return canonical_theme, canonical_subtheme, False


def normalize_sentiment(value: Any) -> str:
    if is_artifact(value):
        return "Not mentioned"
    key = norm_key(value)
    if not key or key == "not mentioned":
        return "Not mentioned"
    if key in {"positive", "negative", "neutral", "mixed"}:
        return key.capitalize()
    if "neg" in key:
        return "Negative"
    if "pos" in key:
        return "Positive"
    if "mixed" in key:
        return "Mixed"
    if "neutral" in key:
        return "Neutral"
    return norm_text(value)


def quote_status(quote: Any, review_text: Any) -> str:
    q = str(quote if quote is not None else "").replace("\r\n", "\n")
    text = str(review_text if review_text is not None else "").replace("\r\n", "\n")
    if not q or q == "Not mentioned":
        return "missing"
    return "verified" if q in text else "unverified"


def tokenize(value: Any) -> list[str]:
    tokens = re.sub(r"[^a-z0-9]+", " ", norm_key(value)).split(" ")
    return [token for token in tokens if len(token) >= 4 and token not in _STOPWORDS]


def clean_field(value: Any) -> str:
    if is_artifact(value):
        return "Not mentioned"
    text = norm_text(value)
    return text or "Not mentioned"


def strip_label(value: Any) -> str:
    return _LABEL.sub("", norm_text(value), count=1)


_BOILERPLATE = set({"experience", "ensure", "about", "want", "bookings", "receive", "would", "expects", "like", "wishes", "regarding", "ensuring", "expectation", "better", "problem", "wish", "experiences", "issues", "expect", "user", "professionals", "related", "problems", "good", "need", "needs", "received", "users", "company", "mentions", "provide", "customer", "experienced", "services", "professional", "providing", "wants", "urbanclap", "urban", "expected", "needed", "issue", "wanted", "customers", "service", "reviewer", "booking", "provided"})
_CONCEPT_GROUPS = [["arrive", "arrived", "come", "came", "show", "shown", "turn", "turned", "appear", "reach", "reached", "attend", "visit", "visited", "absent", "noshow", "delivery", "deliver", "delivered"], ["cancel", "cancelled", "canceled", "cancellation", "cancelling"], ["price", "pricing", "cost", "charge", "charged", "fee", "amount", "expensive", "costly", "rate", "hike", "overcharge", "overcharged", "overcharging", "payment", "paid", "pay", "fair", "fairly", "affordable", "afford", "atrocious", "cheap", "gst", "tax", "taxes", "rupees", "inr"], ["refund", "refunded", "reimburse", "reimbursement", "money"], ["late", "delay", "delayed", "wait", "waited", "waiting", "punctual", "punctuality", "timely", "slow", "time", "ontime"], ["fix", "fixed", "repair", "repaired", "resolve", "resolved", "resolution", "solve", "solved", "solution", "unresolved"], ["rude", "rudeness", "conduct", "behaviour", "behavior", "misbehave", "misbehaved", "disrespect", "disrespectful", "impolite", "unprofessional", "attitude"], ["support", "care", "helpline", "agent", "executive", "representative"], ["app", "application", "website", "platform", "interface", "software"], ["clean", "cleaned", "cleaning", "dirty", "hygiene", "hygienic", "spotless", "dust", "dusty", "mess", "messy"], ["slot", "availability", "available", "unavailable", "schedule", "scheduled", "scheduling", "appointment", "reschedule", "rescheduled"], ["quote", "quoted", "estimate", "estimated", "hidden", "transparent", "transparency", "upfront", "extra", "additional", "unexpected"], ["confirm", "confirmation", "confirmed", "notify", "notification", "inform", "informed", "update", "communicate", "communication", "message", "alert"], ["fridge", "refrigerator", "appliance", "geyser", "washing", "machine"], ["return", "returned", "recur", "recurred", "recurring", "resurface", "resurfaces", "resurfaced", "reappear", "reappeared", "again", "repeat", "repeated", "repeatedly", "twice"], ["easy", "simple", "convenient", "convenience", "smooth", "seamless", "hassle", "effortless", "quick", "quickly", "fast", "easily"], ["trust", "trusted", "safe", "safety", "secure", "unsafe", "reliable", "reliability", "dependable", "fraud", "dupe", "scam", "cheat", "cheated", "fake"], ["work", "workmanship", "quality", "skill", "skilled", "untrained", "unskilled", "incompetent", "poor", "bad", "worst", "terrible", "stain", "stains", "greasy", "greesy", "dirty", "unclean", "degraded"], ["damage", "damaged", "broke", "broken", "scratch", "scratched", "break"], ["compare", "cheaper", "alternative", "local", "competitor", "offline", "vendor", "another", "other"]]


def _stem_word(word: str) -> str:
    token = str(word).lower()
    for suffix in ("ing", "ed", "es", "s", "ly", "ment"):
        if len(token) - len(suffix) >= 4 and token.endswith(suffix):
            return token[: -len(suffix)]
    return token


_CONCEPT_OF = {_stem_word(w): f"c{i}" for i, group in enumerate(_CONCEPT_GROUPS) for w in group}


def _to_concept(word: str) -> str:
    return _CONCEPT_OF.get(_stem_word(word)) or _stem_word(word)


def _raw_words(value: Any) -> list[str]:
    return [w for w in re.sub(r"[^a-z0-9]+", " ", norm_key(value)).split(" ") if w]


def ground_check(value: Any, review_text: Any) -> tuple[str, str]:
    """Return (text, status); status is empty, grounded, rejected or unverifiable.

    Mirrors the n8n Parse Analysis grounding: concept overlap (stems plus small
    equivalent-word groups) must cover at least half of the field's content
    concepts and at least two when it has two or more. One shared word is not enough.
    """
    text = norm_text(value)
    if not text or text == "Not mentioned" or is_artifact(text):
        return (text or "Not mentioned", "empty")
    if not re.search(r"[a-z]", str(review_text or ""), re.IGNORECASE):
        return (text, "unverifiable")
    review_words = _raw_words(review_text)
    review_concepts = {_to_concept(w) for w in review_words}
    review_numbers = set(re.findall(r"\d+", str(review_text)))
    words = _raw_words(strip_label(text))
    rejected = ("Not mentioned", "rejected")
    if any(w.isdigit() and w not in review_numbers for w in words):
        return rejected
    concepts = {
        _to_concept(w) for w in words
        if not w.isdigit() and len(w) >= 3 and w not in _STOPWORDS and w not in _BOILERPLATE
    }
    if not concepts:
        return rejected
    matched = len(concepts & review_concepts)
    if matched >= min(2, len(concepts)) and matched / len(concepts) >= 0.5:
        return (text, "grounded")
    return rejected


def ground_text(value: Any, review_text: Any) -> str:
    return ground_check(value, review_text)[0]


def field_grounding_stats(values: dict[str, Any], review_text: Any) -> dict[str, Any]:
    stats: dict[str, Any] = {"grounded": 0, "rejected": [], "unverifiable": []}
    for key, value in values.items():
        _, status = ground_check(clean_field(value), review_text)
        if status == "grounded":
            stats["grounded"] += 1
        elif status == "rejected":
            stats["rejected"].append(key)
        elif status == "unverifiable":
            stats["unverifiable"].append(key)
    return stats


def evidence_issues(stats: dict[str, Any]) -> list[str]:
    issues = []
    if len(stats["rejected"]) >= 2:
        issues.append("unsupported analytic fields rejected: " + ", ".join(stats["rejected"]))
    if stats["unverifiable"]:
        issues.append("analytic fields cannot be machine-verified (non-Latin text)")
    return issues


def derive_confidence(is_valid: bool, stats: dict[str, Any]) -> str:
    """Confidence from validated evidence only; the model's own label is never used."""
    if not is_valid:
        return "Low"
    return "High" if not stats["rejected"] and stats["grounded"] >= 2 else "Medium"


def _build_return_behaviour(sentence: str) -> str:
    past = bool(re.search(r"\b(?:booked|used|ordered|renewed|subscribed)\b", sentence, re.IGNORECASE)) and not bool(
        re.search(r"\b(?:will|would|'ll|plan to|intend to)\b", sentence, re.IGNORECASE)
    )
    return ("Customer-reported past: " if past else "Intention: ") + sentence


def repeat_impact(review_text: Any) -> dict[str, str]:
    positive_sentence = ""
    negative_sentence = ""
    text = normalise_apostrophes(norm_text(review_text))
    for raw_sentence in re.split(r"[.!?;]+|\n+", text):
        sentence = norm_text(raw_sentence)
        if not sentence:
            continue
        explicit_reliance_risk = bool(_EXPLICIT_RELIANCE_RISK.search(sentence))
        if not _FIRST_PERSON.search(sentence) and not explicit_reliance_risk:
            continue
        if explicit_reliance_risk or any(pattern.search(sentence) for pattern in _NEGATIVE_PATTERNS):
            if not negative_sentence:
                negative_sentence = sentence[:280].strip()
            continue
        if not positive_sentence and any(pattern.search(sentence) for pattern in _POSITIVE_PATTERNS):
            positive_sentence = sentence[:280].strip()

    if positive_sentence and negative_sentence:
        return {
            "impact": "Mixed",
            "reason": positive_sentence,
            "nonReturnSignal": negative_sentence,
            "returnBehaviour": _build_return_behaviour(positive_sentence),
        }
    if positive_sentence:
        return {
            "impact": "Positive",
            "reason": positive_sentence,
            "nonReturnSignal": "Not mentioned",
            "returnBehaviour": _build_return_behaviour(positive_sentence),
        }
    if negative_sentence:
        return {
            "impact": "Negative",
            "reason": "Not mentioned",
            "nonReturnSignal": negative_sentence,
            "returnBehaviour": "Not mentioned",
        }
    return {
        "impact": "Unclear",
        "reason": "Not mentioned",
        "nonReturnSignal": "Not mentioned",
        "returnBehaviour": "Not mentioned",
    }


_NEGATED_SEVERITY_PHRASE = re.compile(
    r"\b(?:not|no|never|without|did not|didn't|was not|wasn't|is not|isn't|were not|weren't)\s+"
    r"(?:(?:any|a|an|the)\s+)?(?:injur(?:y|ed|ies)?|unsafe|safety hazard|health hazard|theft|stolen|stole|"
    r"property damage|damaged|burn(?:ed|s|ing)?|poor (?:service|quality|work)|bad (?:service|experience)|"
    r"worst|terrible|horrible|rude|unprofessional|untrained|incomplete work|left dirty|"
    r"unexpected charge|extra charge|additional charge|hidden charges?|overcharg\w*|"
    r"price increase|prices? increased|charged more|refund refused|unresolved|not fixed|not resolved|not solved)\b",
    re.IGNORECASE,
)


_REPAIR_RECURRENCE = re.compile(
    r"\b(?:resurfac\w*|(?:comes?|came) back|keeps coming back|reappear\w*|recur\w*|again|twice|multiple times|repeatedly)\b",
    re.IGNORECASE,
)


def deterministic_severity(review_text: Any) -> int:
    text = normalise_apostrophes(norm_text(review_text)).lower()
    # Remove explicitly negated failure descriptors before keyword scoring.
    text = _NEGATED_SEVERITY_PHRASE.sub(" ", text)
    if _SEVERITY_5.search(text):
        return 4
    if _SEVERITY_5_MEDICAL.search(text) and _SEVERITY_5_PAIN.search(text):
        return 4
    if (
        _UNRESOLVED_REPAIR_CONTEXT.search(text)
        and _REPAIR_RECURRENCE.search(text)
    ) or (
        _SEVERITY_4_REPEAT.search(text)
        and _SEVERITY_4_REPEAT_CONTEXT.search(text)
    ) or (
        _SEVERITY_4_UNRESOLVED.search(text)
        and _SEVERITY_4_FOLLOWUP.search(text)
    ) or (
        _SEVERITY_4_PAYMENT.search(text)
        and _SEVERITY_4_REFUND.search(text)
        and _SEVERITY_4_REFUSED.search(text)
    ):
        return 4
    if any(pattern.search(text) for pattern in _SEVERITY_3):
        return 3
    if _SEVERITY_2.search(text):
        return 2
    if _SEVERITY_1.search(text):
        return 1
    return 0


def has_suggestion(review_text: Any, unmet_need: Any) -> bool:
    if norm_key(unmet_need).startswith("customer suggests:"):
        return True
    return bool(_SUGGESTION.search(normalise_apostrophes(norm_text(review_text))))


def deterministic_opportunity(severity: int, review_text: Any, unmet_need: Any) -> None:
    """Return no score until frequency, retention impact and addressability are evidenced.

    Severity is not a substitute for opportunity. The current review schema does
    not contain independently validated retention-impact and addressability
    dimensions, so assigning a numeric opportunity score would imply unsupported
    precision. Theme frequency is available only after valid-record aggregation.
    """
    return None


def stable_hash(*parts: Any) -> str:
    seed = "|".join(norm_text(part) for part in parts)
    return "hash_" + hashlib.sha1(seed.encode("utf-8")).hexdigest()[:16]


def extract_review_id(review_id: Any, review_url: Any) -> str:
    for candidate in (review_id, review_url):
        text = str(candidate if candidate is not None else "").strip()
        if not text:
            continue
        match = _REVIEW_ID_PARAM.search(text)
        if match:
            return match.group(1)
        match = _REVIEW_PATH.search(text)
        if match:
            return match.group(1)
    identifier = str(review_id if review_id is not None else "").strip()
    if identifier and not re.match(r"^https?://", identifier, re.IGNORECASE):
        return identifier[4:] if identifier.lower().startswith("url_") else identifier
    return ""


def is_earnings_call(value: Any) -> bool:
    return bool(_EARNINGS_CALL.search(str(value or "")))


def is_quick_service(value: Any) -> bool:
    return bool(_QUICK_SERVICE.search(str(value or "")))


DEVANAGARI = re.compile(r"[\u0900-\u097F]")
OTHER_SCRIPT = re.compile(
    r"[\u0400-\u04FF\u0530-\u058F\u0600-\u06FF\u0750-\u077F\u0900-\u097F"
    r"\u0980-\u09FF\u0A00-\u0A7F\u0A80-\u0AFF\u0B00-\u0B7F\u0B80-\u0BFF"
    r"\u0C00-\u0C7F\u0C80-\u0CFF\u0D00-\u0D7F\u0E00-\u0E7F\u0E80-\u0EFF"
    r"\u1000-\u109F\u10A0-\u10FF\u1100-\u11FF\u1200-\u137F\u13A0-\u13FF"
    r"\u1400-\u167F\u1680-\u169F\u16A0-\u16FF\u1780-\u17FF\u1800-\u18AF"
    r"\u1E00-\u1EFF\u2C60-\u2C7F\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF"
    r"\uA640-\uA69F\uAC00-\uD7AF\uF900-\uFAFF\uFB50-\uFDFF\uFE70-\uFEFF]"
)
HINGLISH_MARKERS = {
    "bhai", "yaar", "nahi", "nahin", "kya", "bahut", "bohot", "bahot",
    "accha", "acha", "theek", "thik", "paisa", "paise", "kaam", "karo",
    "kiya", "raha", "rahi", "kuch", "sab", "log", "aap", "mera", "meri",
    "hum", "tum", "bhaiya", "didi", "ghatiya", "bakwas", "bekar", "faltu",
    "zyada", "jyada", "sahi", "galat",
}


def hinglish_matches(value: Any) -> list[str]:
    tokens = re.findall(r"[a-zA-Z]+", str(value or "").lower())
    return sorted({token for token in tokens if token in HINGLISH_MARKERS})


def language_bucket(value: Any) -> str:
    text = str(value or "")
    if DEVANAGARI.search(text):
        return "Devanagari"
    if OTHER_SCRIPT.search(text) and not re.search(r"[A-Za-z]", text):
        return "Other non-Latin script"
    if len(hinglish_matches(text)) >= 2:
        return "Hinglish markers (heuristic)"
    return "Latin script"
