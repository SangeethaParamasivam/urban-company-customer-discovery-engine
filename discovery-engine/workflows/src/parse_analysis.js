const originalReviews = $("Limit").all();
const expectedKeys = [
  "theme", "subtheme", "sentiment", "customerNeed", "expectation", "trigger",
  "painPoint", "experience", "repeatBookingImpact", "repeatBookingReason",
  "nonReturnSignal", "returnBehaviour", "alternative", "unmetNeed", "segmentContext",
  "severity", "opportunityScore", "quote", "confidence"
];
const canonicalThemes = [
  "Trust & Safety", "Booking & Availability", "Service Experience",
  "Pricing & Transparency", "Professional Quality", "Customer Support",
  "App & Technology", "Convenience", "Other"
];
const canonicalSentiments = ["Positive", "Negative", "Neutral", "Mixed"];
const defaultOutput = {
  theme: "REPLACE",
  subtheme: "REPLACE",
  sentiment: "REPLACE",
  customerNeed: "Not mentioned",
  expectation: "Not mentioned",
  trigger: "Not mentioned",
  painPoint: "Not mentioned",
  experience: "REPLACE",
  repeatBookingImpact: "Unclear",
  repeatBookingReason: "Not mentioned",
  nonReturnSignal: "Not mentioned",
  returnBehaviour: "Not mentioned",
  alternative: "Not mentioned",
  unmetNeed: "Not mentioned",
  segmentContext: "Not mentioned",
  severity: 0,
  opportunityScore: null,
  quote: "REPLACE",
  confidence: "High"
};

const themeAliases = {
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
  "other": "Other"
};

const subthemeAliases = {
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
  "refund not processed": "Refund Delay",
  "refund delay": "Refund Delay",
  "price complaint": "Price Complaint",
  "pricing complaint": "Price Complaint",
  "unresolved service": "Unresolved Service",
  "poor customer service": "Poor Support Handling",
  "ai agent misunderstanding": "AI Agent Misunderstanding",
  "unresolved complaints": "Unresolved Complaints",
  "unresolved customer support": "Unresolved Customer Support",
  "unresolved issues with support staff": "Unresolved Issues with Support Staff",
};

const themeAliasEntries = Object.entries(themeAliases).sort((a, b) => b[0].length - a[0].length);
const subthemeAliasEntries = Object.entries(subthemeAliases).sort((a, b) => b[0].length - a[0].length);

const normText = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
const normKey = (v) => normText(v).toLowerCase();
const normaliseApostrophes = (v) => String(v ?? "").replace(/[\u2018\u2019\uFFFD]/g, "'");
const isPlaceholder = (v) => /^\s*REPLACE\s*$/i.test(String(v ?? ""));
const isRepeatArtifact = (v) => /^\s*REPEAT:/i.test(String(v ?? ""));
const isArtifact = (v) => isPlaceholder(v) || isRepeatArtifact(v);
const textValue = (v) => isArtifact(v)
  ? "Not mentioned"
  : (v === undefined || v === null || String(v).trim() === "" ? "Not mentioned" : v);
const cleanField = (v) => {
  const text = textValue(v);
  return text === "Not mentioned" ? text : normText(text);
};
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const phraseIn = (text, phrase) => {
  const haystack = normKey(text);
  const needle = normKey(phrase);
  if (!haystack || !needle) return false;
  const pattern = new RegExp("(^|[^a-z0-9])" + escapeRegExp(needle) + "([^a-z0-9]|$)", "i");
  return pattern.test(haystack);
};
const mapLookup = (entries, value) => {
  for (const [alias, canonical] of entries) {
    if (phraseIn(value, alias)) return canonical;
  }
  return "";
};
const normaliseTheme = (v) => {
  if (isArtifact(v)) {
    return { value: "Not mentioned", valid: false, issue: "Theme contains placeholder or processing artifact" };
  }
  const n = normKey(v);
  if (!n || n === "not mentioned") {
    return { value: "Not mentioned", valid: false, issue: "Theme missing or empty" };
  }
  const exact = canonicalThemes.find((c) => normKey(c) === n);
  if (exact) return { value: exact, valid: true, issue: "" };
  const mapped = mapLookup(themeAliasEntries, v);
  if (mapped) return { value: mapped, valid: true, issue: "" };
  return { value: normText(v), valid: false, issue: "Theme outside allowlist: " + normText(v) };
};
const normaliseSentiment = (v) => {
  if (isArtifact(v)) {
    return { value: "Not mentioned", valid: false, issue: "Sentiment contains placeholder or processing artifact" };
  }
  const n = normKey(v);
  if (!n || n === "not mentioned") {
    return { value: "Not mentioned", valid: false, issue: "Sentiment missing or empty" };
  }
  const exact = canonicalSentiments.find((c) => normKey(c) === n);
  if (exact) return { value: exact, valid: true, issue: "" };
  if (n.includes("neg")) return { value: "Negative", valid: true, issue: "" };
  if (n.includes("pos")) return { value: "Positive", valid: true, issue: "" };
  if (n.includes("mixed")) return { value: "Mixed", valid: true, issue: "" };
  if (n.includes("neutral")) return { value: "Neutral", valid: true, issue: "" };
  return { value: normText(v), valid: false, issue: "Sentiment outside allowlist: " + normText(v) };
};
const normaliseSubtheme = (v) => {
  if (isArtifact(v)) return "Not mentioned";
  const text = normText(v);
  if (!text || normKey(text) === "not mentioned") return "Not mentioned";
  const mapped = mapLookup(subthemeAliasEntries, text);
  return mapped || text;
};
const subthemeTheme = {
  "Unexpected Charges": "Pricing & Transparency", "Price Increase": "Pricing & Transparency",
  "Subscription Renewal": "Pricing & Transparency", "Transparent Pricing": "Pricing & Transparency", "Price Complaint": "Pricing & Transparency",
  "Booking Cancellation": "Booking & Availability", "Late Arrival": "Booking & Availability",
  "Professional No-Show": "Booking & Availability", "Poor Work Quality": "Service Experience", "Incomplete Work": "Service Experience",
  "Unprofessional Behaviour": "Professional Quality", "Rude Behaviour": "Professional Quality", "Unresolved Repair": "Service Experience", "Unresolved Service": "Service Experience",
  "Poor Support Handling": "Customer Support", "Support Praise": "Customer Support", "Refund Refused": "Customer Support", "Refund Delay": "Customer Support",
  "App Malfunction": "App & Technology", "Ease of Use": "Convenience", "Property Damage": "Trust & Safety",
  "Fraud": "Trust & Safety", "AI Agent Misunderstanding": "Customer Support", "Unresolved Complaints": "Customer Support",
  "Unresolved Customer Support": "Customer Support", "Unresolved Issues with Support Staff": "Customer Support"
};
const unresolvedRepairContext = /\b(?:repair|repaired|revisit|fridge|refrigerator|appliance)\b[^;]{0,220}\b(?:unresolved|not fixed|not resolved|problem (?:remains|persists|resurfac(?:e|es|ed|ing)|(?:comes?|came) back|keeps coming back|reappear(?:s|ed)?|recur(?:s|red)?)|issue (?:remains|persists)|no further visit|repair failed|failed again)\b|\b(?:unresolved|not fixed|not resolved|problem (?:remains|persists|resurfac(?:e|es|ed|ing)|(?:comes?|came) back|keeps coming back|reappear(?:s|ed)?|recur(?:s|red)?)|issue (?:remains|persists))\b[^;]{0,220}\b(?:repair|repaired|revisit|fridge|refrigerator|appliance)\b/i;
const reconcileTaxonomy = (theme, subtheme, reviewText = "") => {
  const repairText = normText(reviewText);
  const mislabelledCancellation = theme === "Booking & Availability" && subtheme === "Booking Cancellation" && !/cancel/i.test(repairText);
  if (unresolvedRepairContext.test(repairText) && (theme === "Customer Support" || mislabelledCancellation || ["Poor Support Handling", "Support Refusal", "Customer Support"].includes(subtheme))) {
    return { theme: "Service Experience", subtheme: "Unresolved Repair", corrected: theme !== "Service Experience" || subtheme !== "Unresolved Repair" };
  }
  return { theme: subthemeTheme[subtheme] || theme, subtheme, corrected: Boolean(subthemeTheme[subtheme] && subthemeTheme[subtheme] !== theme) };
};
const normalizeLineEndings = (v) => String(v ?? "").replace(/\r\n/g, "\n");
const quoteIsVerbatim = (quote, reviewText) => {
  const q = normalizeLineEndings(quote);
  const t = normalizeLineEndings(reviewText);
  return q.length > 0 && t.includes(q);
};

const STOPWORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "have", "has", "had", "was", "were",
  "are", "but", "not", "you", "your", "they", "their", "them", "she", "her", "him", "his",
  "its", "our", "ours", "about", "after", "before", "when", "then", "than", "into", "over",
  "under", "again", "also", "very", "just", "can", "could", "would", "should", "will", "shall",
  "may", "might", "must", "been", "being", "does", "did", "doing", "there", "here", "what",
  "which", "who", "whom", "why", "how", "all", "any", "both", "each", "few", "more", "most",
  "other", "some", "such", "only", "own", "same", "too", "now", "out", "off", "up", "down",
  "on", "in", "at", "to", "of", "a", "an", "is", "it", "as", "by", "or", "if", "be", "do",
  "so", "we", "i", "me", "my", "us", "he", "she"
]);
const tokenize = (v) => normKey(v)
  .replace(/[^a-z0-9]+/g, " ")
  .split(" ")
  .filter((t) => t.length >= 4 && !STOPWORDS.has(t));
const stripLabel = (v) => normText(v).replace(
  /^(mentions|actual|customer-reported past|customer-reported|intention|return behaviour|return behavior|return reason|non-return signal|customer suggests|the reviewer says)\s*:\s*/i,
  ""
);
const hasLatin = (v) => /[a-z]/i.test(String(v ?? ""));
// Field-level grounding. A model-written analytic field is accepted only when its content concepts are supported
// by the review: stems and a small set of equivalent-word groups allow legitimate paraphrase, but a single shared
// word is not enough. Generic analysis words ("customer wants service") carry no evidence and are ignored.
const BOILERPLATE = new Set(["customer", "customers", "wants", "want", "wanted", "needs", "need", "needed", "expects", "expect", "expected", "expectation", "experienced", "experience", "experiences", "reviewer", "service", "services", "booking", "bookings", "professional", "professionals", "urban", "company", "urbanclap", "issue", "issues", "problem", "problems", "better", "good", "mentions", "user", "users", "provide", "provided", "providing", "ensure", "ensuring", "receive", "received", "regarding", "related", "about", "wish", "wishes", "would", "like"]);
const CONCEPT_GROUPS = [["arrive", "arrived", "come", "came", "show", "shown", "turn", "turned", "appear", "reach", "reached", "attend", "visit", "visited", "absent", "noshow", "delivery", "deliver", "delivered"], ["cancel", "cancelled", "canceled", "cancellation", "cancelling"], ["price", "pricing", "cost", "charge", "charged", "fee", "amount", "expensive", "costly", "rate", "hike", "overcharge", "overcharged", "overcharging", "payment", "paid", "pay", "fair", "fairly", "affordable", "afford", "atrocious", "cheap", "gst", "tax", "taxes", "rupees", "inr"], ["refund", "refunded", "reimburse", "reimbursement", "money"], ["late", "delay", "delayed", "wait", "waited", "waiting", "punctual", "punctuality", "timely", "slow", "time", "ontime"], ["fix", "fixed", "repair", "repaired", "resolve", "resolved", "resolution", "solve", "solved", "solution", "unresolved"], ["rude", "rudeness", "conduct", "behaviour", "behavior", "misbehave", "misbehaved", "disrespect", "disrespectful", "impolite", "unprofessional", "attitude"], ["support", "care", "helpline", "agent", "executive", "representative"], ["app", "application", "website", "platform", "interface", "software"], ["clean", "cleaned", "cleaning", "dirty", "hygiene", "hygienic", "spotless", "dust", "dusty", "mess", "messy"], ["slot", "availability", "available", "unavailable", "schedule", "scheduled", "scheduling", "appointment", "reschedule", "rescheduled"], ["quote", "quoted", "estimate", "estimated", "hidden", "transparent", "transparency", "upfront", "extra", "additional", "unexpected"], ["confirm", "confirmation", "confirmed", "notify", "notification", "inform", "informed", "update", "communicate", "communication", "message", "alert"], ["fridge", "refrigerator", "appliance", "geyser", "washing", "machine"], ["return", "returned", "recur", "recurred", "recurring", "resurface", "resurfaces", "resurfaced", "reappear", "reappeared", "again", "repeat", "repeated", "repeatedly", "twice"], ["easy", "simple", "convenient", "convenience", "smooth", "seamless", "hassle", "effortless", "quick", "quickly", "fast", "easily"], ["trust", "trusted", "safe", "safety", "secure", "unsafe", "reliable", "reliability", "dependable", "fraud", "dupe", "scam", "cheat", "cheated", "fake"], ["work", "workmanship", "quality", "skill", "skilled", "untrained", "unskilled", "incompetent", "poor", "bad", "worst", "terrible", "stain", "stains", "greasy", "greesy", "dirty", "unclean", "degraded"], ["damage", "damaged", "broke", "broken", "scratch", "scratched", "break"], ["compare", "cheaper", "alternative", "local", "competitor", "offline", "vendor", "another", "other"]];
const stemWord = (w) => {
  let t = String(w).toLowerCase();
  for (const suffix of ["ing", "ed", "es", "s", "ly", "ment"]) {
    if (t.length - suffix.length >= 4 && t.endsWith(suffix)) { t = t.slice(0, -suffix.length); break; }
  }
  return t;
};
const conceptOf = new Map();
CONCEPT_GROUPS.forEach((group, i) => group.forEach((w) => conceptOf.set(stemWord(w), "c" + i)));
const toConcept = (w) => conceptOf.get(stemWord(w)) || stemWord(w);
const rawWords = (v) => normKey(v).replace(/[^a-z0-9]+/g, " ").split(" ").filter(Boolean);
const isNumber = (w) => /^\d+$/.test(w);
const groundCheck = (value, reviewText) => {
  const text = normText(value);
  if (!text || text === "Not mentioned" || isArtifact(text)) return { text: text || "Not mentioned", status: "empty" };
  if (!hasLatin(reviewText)) return { text, status: "unverifiable" };
  const reviewWords = rawWords(reviewText);
  const reviewConcepts = new Set(reviewWords.map(toConcept));
  const reviewNumbers = new Set(String(reviewText).match(/\d+/g) || []);
  const words = rawWords(stripLabel(text));
  const rejected = { text: "Not mentioned", status: "rejected" };
  if (words.some((w) => isNumber(w) && !reviewNumbers.has(w))) return rejected;
  const concepts = new Set(words
    .filter((w) => !isNumber(w) && w.length >= 3 && !STOPWORDS.has(w) && !BOILERPLATE.has(w))
    .map(toConcept));
  if (!concepts.size) return rejected;
  let matched = 0;
  concepts.forEach((c) => { if (reviewConcepts.has(c)) matched++; });
  return matched >= Math.min(2, concepts.size) && matched / concepts.size >= 0.5
    ? { text, status: "grounded" }
    : rejected;
};
const groundText = (value, reviewText) => groundCheck(value, reviewText).text;

const otherSubject = "(?:(?!\\b(?:they|he|she|customer|customers|people|someone|professionals?|technicians?)\\b)[^.!?;])";
const positivePatterns = [
  new RegExp("\\b(?:i|we)\\b" + otherSubject + "{0,40}\\b(?:will|would|'ll|shall|am going to|are going to|plan to|intend to)\\b" + otherSubject + "{0,40}\\b(?:book|rebook|use|order|hire|continue|renew|subscribe)\\b[^.!?;]{0,30}\\bagain\\b", "i"),
  new RegExp("\\b(?:i|we)\\b" + otherSubject + "{0,50}\\b(?:booked|used|ordered|renewed|subscribed)\\b[^.!?;]{0,20}\\b(?:again|twice|multiple times|several times)\\b", "i"),
  new RegExp("\\b(?:i|we)\\b" + otherSubject + "{0,40}\\b(?:will|would|'ll)\\b[^.!?;]{0,40}\\b(?:continue|keep)\\b[^.!?;]{0,40}\\b(?:using|booking|with)\\b", "i"),
  /\bnext time\b[^.!?;]{0,40}\b(?:i|we)\b[^.!?;]{0,40}\b(?:will|would|'ll)\b[^.!?;]{0,40}\b(?:book|use|order)\b/i,
  new RegExp("\\b(?:i|we)\\b" + otherSubject + "{0,60}\\b(?:definitely|surely|certainly)\\b[^.!?;]{0,30}\\b(?:book|use|order)\\b[^.!?;]{0,20}\\bagain\\b", "i")
];
const negativePatterns = [
  /\b(?:i|we)\b[^.!?;]{0,45}\b(?:will never|never|won't|will not|would not|wouldn't|no longer|stopped|stop|quit|avoid)\b[^.!?;]{0,45}\b(?:book|rebook|use|hire|order|renew|subscribe)\b[^.!?;]{0,35}\b(?:again|urban company|urbanclap|this app|the app|this service|them)\b/i,
  /\b(?:i|we)\b[^.!?;]{0,35}\b(?:uninstalled|deleted)\b[^.!?;]{0,25}\b(?:urban company|urbanclap|app|application)\b/i,
  /\b(?:i|we)\b[^.!?;]{0,45}\b(?:switched|moved|went)\b[^.!?;]{0,25}\bto\b[^.!?;]{1,45}\b(?:instead|rather than|other provider|another app|local provider|competitor)\b/i,
  /\b(?:i|we)\b[^.!?;]{0,25}\b(?:done with|had enough of|tired of)\s+(?:urban company|urbanclap|the app|this service|their service)\b/i,
  /\bif this happens again\b[^.!?;]{0,25}\b(?:i|we)\b[^.!?;]{0,20}\b(?:stop|quit|avoid)\b[^.!?;]{0,20}\b(?:using|booking|with)\b/i
];
const firstPerson = /\b(?:i|we|my|me|us|our)\b/i;
const explicitRelianceRisk = /\b(?:do not|don.t) rely on urban company\b[^.!?;]{0,80}\b(?:service|booking|help)\b[^.!?;]{0,30}\burgent(?:ly)?\b/i;
const splitSentences = (text) => normaliseApostrophes(normText(text)).split(/[.!?;]+|\n+/);
const clip = (text, limit) => (text.length > limit ? text.slice(0, limit).trim() : text);
const repeatImpact = (reviewText) => {
  let positiveSentence = "";
  let negativeSentence = "";
  for (const rawSentence of splitSentences(reviewText)) {
    const sentence = normText(rawSentence);
    if (!sentence) continue;
    const explicitRisk = explicitRelianceRisk.test(sentence);
    if (!firstPerson.test(sentence) && !explicitRisk) continue;
    const negative = explicitRisk || negativePatterns.some((pattern) => pattern.test(sentence));
    if (negative) {
      if (!negativeSentence) negativeSentence = clip(sentence, 280);
      continue;
    }
    if (!positiveSentence && positivePatterns.some((pattern) => pattern.test(sentence))) {
      positiveSentence = clip(sentence, 280);
    }
  }
  if (positiveSentence && negativeSentence) {
    return {
      impact: "Mixed",
      reason: positiveSentence,
      nonReturnSignal: negativeSentence,
      returnBehaviour: buildReturnBehaviour(positiveSentence)
    };
  }
  if (positiveSentence) {
    return {
      impact: "Positive",
      reason: positiveSentence,
      nonReturnSignal: "Not mentioned",
      returnBehaviour: buildReturnBehaviour(positiveSentence)
    };
  }
  if (negativeSentence) {
    return {
      impact: "Negative",
      reason: "Not mentioned",
      nonReturnSignal: negativeSentence,
      returnBehaviour: "Not mentioned"
    };
  }
  return {
    impact: "Unclear",
    reason: "Not mentioned",
    nonReturnSignal: "Not mentioned",
    returnBehaviour: "Not mentioned"
  };
};
function buildReturnBehaviour(sentence) {
  const past = /\b(?:booked|used|ordered|renewed|subscribed)\b/i.test(sentence) &&
    !/\b(?:will|would|'ll|plan to|intend to)\b/i.test(sentence);
  return (past ? "Customer-reported past: " : "Intention: ") + sentence;
}

const severityText = (v) => normaliseApostrophes(normText(v)).toLowerCase();
const severityRules = [
  {
    level: 4,
    test: (t) =>
      /\b(?:injur(?:y|ed|ies)?|burn(?:ed|s|ing)?|electric(?:al)? shock|electrocut(?:ed|ion)?|caught fire|on fire|fire broke out|theft|stolen|stole|property damage|damaged (?:my|the) (?:property|home|house|wall|floor|furniture)|assault(?:ed)?|physical (?:attack|assault)|unsafe|safety hazard|health hazard)\b/i.test(t) ||
      (/\b(?:doctor|doctors|physio|physiotherapist|hospital)\b/i.test(t) &&
        /\b(?:pain|injur|burn|wound|neck|back|skin|bleed|massage|wax)\b/i.test(t))
  },
  {
    level: 4,
    test: (t) =>
      (unresolvedRepairContext.test(t) && /\b(?:resurfac\w*|(?:comes?|came) back|keeps coming back|reappear\w*|recur\w*|again|twice|multiple times|repeatedly)\b/i.test(t)) ||
      (/\b(?:twice|again and again|multiple times|repeatedly|second time|third time|fourth time|\d+(?:st|nd|rd|th) time)\b/i.test(t) &&
        /\b(?:happened|occurred|failed|cancelled|canceled|no[- ]?show|issue|problem|complain|same)\b/i.test(t)) ||
      (/\b(?:unresolved|not (?:fixed|resolved|solved)|still (?:not|hasn'?t|has not|isn'?t|remains?)|remains? unresolved|problem (?:remains|persists)|wasn'?t (?:fixed|resolved|solved))\b/i.test(t) &&
        /\b(?:follow[- ]?up|revisit(?:ed)?|complaint|complained|contacted|escalat(?:ed|ion)?|technician (?:came|visited|revisited)|contacted (?:them|support|care) again|called (?:them|support|care) again)\b/i.test(t)) ||
      (/\b(?:paid|payment|amount|money)\b/i.test(t) && /\brefund\b/i.test(t) &&
        /\b(?:refused|not possible|wasn'?t possible|isn'?t possible|not provided|not given|denied|no refund|can'?t|cannot|won'?t)\b/i.test(t))
  },
  {
    level: 3,
    test: (t) =>
      /\b(?:no[- ]?show|did not (?:show|turn up)|didn'?t (?:show|turn up)|never (?:showed|turned up)|not (?:show|turn up))\b/i.test(t) ||
      /\b(?:they|company|urban company|professional|technician|provider|booking|appointment)\b[^.!?;]{0,30}\b(?:cancel|cancelled|canceled|cancellation)\b/i.test(t) ||
      /\b(?:unexpected charge|extra charge|additional charge|cancellation fees?|overcharg\w*|hidden charges?|(?:fee|charge|cost)s? (?:are|were|is|was) hidden|charged more than (?:quoted|expected)|price (?:increase|hike|rise) (?:was |is |felt |seems )?(?:without notice|without informing|without telling|unfair|unreasonable)|(?:prices?|price) (?:increased|went up|hiked|has gone up) (?:without notice|without informing|without telling)|increased the price without (?:notice|informing|telling)|price(?:s)? (?:is|are|was|were) (?:too high|unfair|unreasonable|excessive))\b/i.test(t) ||
      /\b(?:(?:random|pending|surprise|undisclosed|hidden)\s+(?:pending\s+)?charges?|(?:charges?[^.!?;]{0,20}(?:are|were|is|was|added|applied|levied)[^.!?;]{0,40}(?:random|pending|hidden|unexpected))|(?:increased|hiked|raised)\s+(?:the\s+)?price\b[^;]{0,220}\b(?:not\s+(?:what\s+)?(?:i|we)\s+(?:had\s+)?expected|unfair|unreasonable|cannot|can't|market standard))\b/i.test(t) ||
      /\b(?:unresolved|not fixed|not resolved|not solved|still not (?:fixed|resolved|working)|poor (?:service|quality|work)|bad (?:service|experience)|worst|terrible|horrible|rude|unprofessional|untrained|incomplete work|left dirty|not clean|remain(?:s|ed)? dirty|damaged|broke(?:n)?|refused|did not (?:complete|do)|didn'?t (?:complete|do))\b/i.test(t)
  },
  {
    level: 2,
    test: (t) => /\b(?:late|delayed?|wait(?:ed|ing)?|slow|disappoint(?:ed|ing)?|frustrat(?:ed|ing)?|inconvenien(?:t|ce)?|rushed|careless|sloppy)\b/i.test(t)
  },
  {
    level: 1,
    test: (t) => /\b(?:slight|minor|small issue|not great|could be better|average)\b/i.test(t)
  }
];
const negatedSeverityPhrase = /\b(?:not|no|never|without|did not|didn't|was not|wasn't|is not|isn't|were not|weren't)\s+(?:(?:any|a|an|the)\s+)?(?:injur(?:y|ed|ies)?|unsafe|safety hazard|health hazard|theft|stolen|stole|property damage|damaged|burn(?:ed|s|ing)?|poor (?:service|quality|work)|bad (?:service|experience)|worst|terrible|horrible|rude|unprofessional|untrained|incomplete work|left dirty|unexpected charge|extra charge|additional charge|hidden charges?|overcharg\w*|price increase|prices? increased|charged more|refund refused|unresolved|not fixed|not resolved|not solved)\b/gi;
const deterministicSeverity = (reviewText) => {
  const t = severityText(reviewText).replace(negatedSeverityPhrase, " ");
  for (const rule of severityRules) {
    if (rule.test(t)) return rule.level;
  }
  return 0;
};
const hasSuggestion = (reviewText, unmetNeed) => {
  if (normKey(unmetNeed).startsWith("customer suggests:")) return true;
  return /\b(?:should|suggest(?:ion|ed)?|would be better|please|need to (?:improve|fix|change)|must (?:improve|fix)|make sure|improve|hope (?:you|they|the company))\b/i.test(normaliseApostrophes(normText(reviewText)));
};
const deterministicOpportunity = (_severity, _reviewText, _unmetNeed) => null;

return items.map((item, index) => {
  const raw = String(item.json.text ?? "");
  let result = null;
  let parseError = "";

  try {
    const cleaned = raw.replace(/```json/gi, "").replace(/```/g, "").trim();
    const first = cleaned.indexOf("{");
    const last = cleaned.lastIndexOf("}");
    if (first < 0 || last <= first) throw new Error("No JSON object found in LLM response");
    result = JSON.parse(cleaned.slice(first, last + 1));
    if (!result || typeof result !== "object" || Array.isArray(result)) {
      throw new Error("Parsed response is not a JSON object");
    }
  } catch (error) {
    parseError = error.message || "Invalid JSON response";
  }

  const missingKeys = result ? expectedKeys.filter((key) => !(key in result)) : expectedKeys;
  const source = originalReviews[index]?.json || {};
  const reviewText = String(source.reviewText ?? "");
  const quote = textValue(result?.quote);
  const quoteVerified = Boolean(result) && quote !== "Not mentioned" && quoteIsVerbatim(quote, reviewText);
  const themeResult = normaliseTheme(result?.theme);
  const sentimentResult = normaliseSentiment(result?.sentiment);
  const sentiment = sentimentResult.value;
  const taxonomy = reconcileTaxonomy(themeResult.value, normaliseSubtheme(result?.subtheme), reviewText);
  const theme = taxonomy.theme;
  const subtheme = taxonomy.subtheme;
  const ANALYTIC_FIELDS = ["customerNeed", "expectation", "trigger", "painPoint", "experience", "unmetNeed", "alternative", "segmentContext"];
  const grounded = {};
  const fieldStats = { grounded: 0, rejected: [], unverifiable: [] };
  for (const key of ANALYTIC_FIELDS) {
    const g = groundCheck(cleanField(result?.[key]), reviewText);
    grounded[key] = g.text;
    if (g.status === "grounded") fieldStats.grounded++;
    else if (g.status === "rejected") fieldStats.rejected.push(key);
    else if (g.status === "unverifiable") fieldStats.unverifiable.push(key);
  }
  const unmetNeed = grounded.unmetNeed;
  const repeat = repeatImpact(reviewText);
  const severity = deterministicSeverity(reviewText);
  const opportunity = deterministicOpportunity(severity, reviewText, unmetNeed);

  // Confidence is derived from validated evidence only; the model's own confidence label is not used.
  let confidence = "Low";

  const validationIssues = [];
  if (missingKeys.length) validationIssues.push("Missing fields: " + missingKeys.join(", "));
  const artifacts = result ? expectedKeys.filter((key) => isArtifact(result[key])) : [];
  if (artifacts.length) validationIssues.push("Placeholder or processing artifact values: " + artifacts.join(", "));
  if (result && expectedKeys.every((key) => String(result[key]) === String(defaultOutput[key]))) {
    validationIssues.push("Suspicious default-value echo");
  }
  if (result && quote === "Not mentioned") {
    validationIssues.push("Quote missing or empty");
  } else if (result && !quoteVerified) {
    validationIssues.push("Quote not verified as exact verbatim in review text");
  }
  if (result && !themeResult.valid) validationIssues.push(themeResult.issue);
  if (result && !sentimentResult.valid) validationIssues.push(sentimentResult.issue);
  if (result && subtheme === "Not mentioned") validationIssues.push("Subtheme missing or empty");
  if (result && fieldStats.rejected.length >= 2) validationIssues.push("Unsupported analytic fields rejected: " + fieldStats.rejected.join(", "));
  if (result && fieldStats.unverifiable.length) validationIssues.push("Analytic fields cannot be machine-verified against non-Latin review text: " + fieldStats.unverifiable.join(", "));

  if (!quoteVerified || !themeResult.valid || !sentimentResult.valid || subtheme === "Not mentioned") {
    confidence = "Low";
  }

  const analysisStatus = !result ? "Parse failed" : (validationIssues.length ? "Incomplete" : "Valid");
  if (analysisStatus !== "Valid") confidence = "Low";
  else confidence = (fieldStats.rejected.length === 0 && fieldStats.grounded >= 2) ? "High" : "Medium";
  if (validationIssues.length) parseError = validationIssues.join("; ");
  const humanReview = analysisStatus !== "Valid" || confidence === "Low" || theme === "Not mentioned";

  return { json: {
    reviewId: source.reviewId || source.id || index + 1,
    reviewText: source.reviewText || "",
    source: source.source || "",
    date: source.date || "",
    reviewUrl: source.reviewUrl || "",
    rating: source.rating ?? "",
    theme,
    subtheme,
    sentiment,
    customerNeed: grounded.customerNeed,
    expectation: grounded.expectation,
    trigger: grounded.trigger,
    painPoint: grounded.painPoint,
    experience: grounded.experience,
    repeatBookingImpact: repeat.impact,
    repeatBookingReason: repeat.reason,
    nonReturnSignal: repeat.nonReturnSignal,
    returnBehaviour: repeat.returnBehaviour,
    alternative: grounded.alternative,
    unmetNeed,
    segmentContext: grounded.segmentContext,
    severity,
    opportunityScore: opportunity,
    quote,
    confidence,
    analysisStatus,
    parseError,
    rawLLMResponse: raw,
    humanReviewFlag: humanReview
      ? (analysisStatus !== "Valid"
        ? "Review - " + analysisStatus + (parseError ? ": " + parseError : "")
        : "Review - Low confidence or missing evidence")
      : ""
  }};
});
