const originalReviews = $("Limit").all();
// Core fields decide whether a record can be trusted at all. A defect in any of them makes the record Incomplete.
const coreKeys = ["theme", "subtheme", "sentiment", "quote"];
// Optional analytic fields are individually grounded in the review; an unsupported one is replaced with
// "Not mentioned" and logged as an internal audit warning. It never invalidates a sound core analysis.
const optionalKeys = ["customerNeed", "expectation", "trigger", "painPoint", "experience", "unmetNeed", "alternative", "segmentContext"];
// Recomputed deterministically by this node from the source review (the model's values are never used).
const derivedKeys = ["repeatBookingImpact", "repeatBookingReason", "nonReturnSignal", "returnBehaviour", "severity", "opportunityScore", "confidence"];
const expectedKeys = [...coreKeys, ...optionalKeys, ...derivedKeys];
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
const CONCEPT_GROUPS = [["arrive", "arrived", "come", "came", "show", "shown", "turn", "turned", "appear", "reach", "reached", "attend", "visit", "visited", "absent", "noshow", "delivery", "deliver", "delivered"], ["cancel", "cancelled", "canceled", "cancellation", "cancelling"], ["price", "pricing", "cost", "charge", "charged", "fee", "amount", "expensive", "costly", "rate", "hike", "overcharge", "overcharged", "overcharging", "payment", "paid", "pay", "fair", "fairly", "affordable", "afford", "atrocious", "cheap", "gst", "tax", "taxes", "rupees", "inr"], ["refund", "refunded", "reimburse", "reimbursement", "money"], ["late", "delay", "delayed", "wait", "waited", "waiting", "punctual", "punctuality", "timely", "slow", "time", "ontime"], ["fix", "fixed", "repair", "repaired", "resolve", "resolved", "resolution", "solve", "solved", "solution", "unresolved"], ["rude", "rudeness", "conduct", "behaviour", "behavior", "misbehave", "misbehaved", "disrespect", "disrespectful", "impolite", "unprofessional", "attitude"], ["support", "care", "helpline", "agent", "executive", "representative"], ["app", "application", "website", "platform", "interface", "software"], ["clean", "cleaned", "cleaning", "dirty", "hygiene", "hygienic", "spotless", "dust", "dusty", "mess", "messy"], ["slot", "availability", "available", "unavailable", "schedule", "scheduled", "scheduling", "appointment", "reschedule", "rescheduled"], ["quote", "quoted", "estimate", "estimated", "hidden", "transparent", "transparency", "upfront", "extra", "additional", "unexpected"], ["confirm", "confirmation", "confirmed", "notify", "notification", "inform", "informed", "update", "communicate", "communication", "message", "alert"], ["fridge", "refrigerator", "appliance", "geyser", "washing", "machine"], ["return", "returned", "recur", "recurred", "recurring", "resurface", "resurfaces", "resurfaced", "reappear", "reappeared", "again", "repeat", "repeated", "repeatedly", "twice"], ["easy", "simple", "convenient", "convenience", "smooth", "seamless", "hassle", "effortless", "quick", "quickly", "fast", "easily"], ["trust", "trusted", "safe", "safety", "secure", "unsafe", "reliable", "reliability", "dependable", "fraud", "dupe", "scam", "cheat", "cheated", "fake"], ["work", "workmanship", "quality", "skill", "skilled", "untrained", "unskilled", "incompetent", "poor", "bad", "worst", "terrible", "stain", "stains", "greasy", "greesy", "dirty", "unclean", "degraded"], ["damage", "damaged", "broke", "broken", "scratch", "scratched", "break"], ["compare", "cheaper", "alternative", "local", "competitor", "offline", "vendor", "another", "other"], ["subscription", "subscriptions", "subscribed", "subscribe", "subscribing", "membership"], ["renew", "renewed", "renewal", "renewing", "renews"]];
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
// Evidence equivalences for the subscription-renewal trigger (all matched inside the same review):
//   subscription = subscription / subscriptions / subscribed / subscribe / membership
//   renewal      = renew / renewed / renewing / renews / renewal / auto-renew
//   plan         = counts as subscription context only next to a renewal word ("renew the same plan", "plan renewal"),
//                  never for "plan to ..." / "plan on ...".
const SUBSCRIPTION_WORDS = /\b(?:subscriptions?|subscribed|subscribe[sd]?|subscribing|memberships?)\b/i;
const RENEWAL_WORDS = /\b(?:renew\w*|auto[- ]?renew\w*)\b/i;
const PLAN_NEAR_RENEWAL = /\brenew\w*(?:\s+\w+){0,4}\s+plans?\b|\bplans?\b(?!\s+(?:to|on)\b)(?:\s+\w+){0,3}\s+renew\w*/i;
const hasSubscriptionContext = (source) => SUBSCRIPTION_WORDS.test(source) || PLAN_NEAR_RENEWAL.test(source);
const subscriptionRenewalEvidence = (reviewText) => {
  const source = normaliseApostrophes(normText(reviewText));
  return RENEWAL_WORDS.test(source) && hasSubscriptionContext(source);
};
const mentionsSubscriptionOrRenewal = /\b(?:subscri\w*|memberships?|renew\w*|auto[- ]?renew\w*)\b/i;
const groundTriggerCheck = (value, reviewText) => {
  const text = normText(value);
  const missing = !text || text === "Not mentioned" || isArtifact(text);
  // Recover an omitted subscription-renewal trigger only from explicit evidence
  // in this item's own source review. No batch-level or prior-item state is used.
  if (missing) {
    return subscriptionRenewalEvidence(reviewText)
      ? { text: "Subscription renewal", status: "grounded" }
      : { text: "Not mentioned", status: "empty" };
  }
  // Any trigger that mentions subscription or renewal needs BOTH contexts in this review.
  if (mentionsSubscriptionOrRenewal.test(text)) {
    if (!subscriptionRenewalEvidence(reviewText)) return { text: "Not mentioned", status: "rejected" };
    if (rawWords(text).length <= 6) return { text: "Subscription renewal", status: "grounded" };
  }
  return groundCheck(text, reviewText);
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
const splitSentences = (text) => normaliseApostrophes(normText(text)).split(/[.!?;]+|\n+/);
const clip = (text, limit) => (text.length > limit ? text.slice(0, limit).trim() : text);
const repeatImpact = (reviewText) => {
  let positiveSentence = "";
  let negativeSentence = "";
  for (const rawSentence of splitSentences(reviewText)) {
    const sentence = normText(rawSentence);
    if (!sentence || !firstPerson.test(sentence)) continue;
    // Advice, warnings and recommendations to other customers are not the
    // reviewer's own repeat-booking decision. Require first-person evidence
    // that also matches one of the explicit personal-intent patterns.
    const negative = negativePatterns.some((pattern) => pattern.test(sentence));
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
      /\b(?:unexpected charge|extra charge|additional charge|cancellation fees?|overcharg\w*|hidden charges?|(?:fee|charge|cost)s? (?:are|were|is|was) hidden|charged more than (?:quoted|expected)|price (?:increase|hike|rise) (?:was |is |felt |seems )?(?:without notice|without informing|without telling|unfair|unreasonable)|(?:prices?|price) (?:increased|went up|hiked|has gone up) (?:without notice|without informing|without telling)|increased the price(?:\s+(?:after|from|by|when|while)\b|\b)|price(?:s)? (?:increased|has increased|were increased|was increased)(?:\s+(?:after|from|by|without|without notice)\b|\b)|price(?:s)? (?:is|are|was|were) (?:too high|unfair|unreasonable|excessive))\b/i.test(t) ||
      /\b(?:unresolved|not fixed|not resolved|not solved|still not (?:fixed|resolved|working)|poor (?:service|quality|work)|bad (?:service|experience)|worst|terrible|horrible|rude|unprofessional|untrained|incomplete work|left dirty|not clean|damaged|broke(?:n)?|refused|did not (?:complete|do)|didn'?t (?:complete|do))\b/i.test(t)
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


const subthemeEvidencePatterns = {
  "Unexpected Charges": /\b(?:unexpected|extra|additional|hidden|unexplained|surprise)\s+(?:charge|charges|fee|fees|cost|costs|amount|payment|tax|taxes)\b|\b(?:charge|charges|fee|fees|cost|costs|amount|payment|tax|taxes)\b[^.!?;]{0,70}\b(?:unexpected|extra|additional|hidden|unexplained|surprise|higher than (?:quoted|expected))\b|\b(?:overcharg\w*|charged (?:me )?(?:extra|more than (?:quoted|expected)|additional|cancellation fees?)|cancellation fees?|surge (?:charge|fee|pricing))\b/i,
  "Price Increase": /\b(?:price|prices|pricing|cost|costs|rate|rates|charge|charges)\b[^.!?;]{0,80}\b(?:increas\w*|went up|go(?:es|ing)? up|hike\w*|rose|risen|raised|higher|more expensive)\b|\b(?:increas\w*|hike\w*|rose|risen|raised)\b[^.!?;]{0,80}\b(?:price|prices|pricing|cost|costs|rate|rates|charge|charges)\b|\bprice hike\b/i,
  "Subscription Renewal": /\b(?:subscription|membership|monthly plan)\b[^.!?;]{0,80}\b(?:renew\w*|auto[- ]?renew\w*|charged again|recurring)\b|\b(?:renew\w*|auto[- ]?renew\w*)\b[^.!?;]{0,80}\b(?:subscription|membership|monthly plan)\b/i,
  "Unresolved Repair": /\b(?:unresolved|not fixed|not repaired|not resolved|not solved|still not (?:fixed|resolved|working)|problem remains|problem still wasn['’]t fixed|problem still was not fixed|issue remains|problem resurfac\w*|repair failed|repair did not work|fix did not work|did not fix|didn't fix|could not fix|couldn't fix|unsuccessful repair)\b|\b(?:repair|refrigerator|fridge|appliance|electrician|technician)\b[^.!?;]{0,100}\b(?:still broken|still not working|broke|broken|damaged|failed|did not fix|didn't fix|could not fix|couldn't fix|unsuccessful|stopped functioning|stopped working)\b/i,
  "Booking Cancellation": /\b(?:cancel\w*|cancellation)\b/i,
  "Professional No-Show": /\b(?:no[- ]?show|did not (?:even )?(?:show|turn up|arrive)|didn't (?:even )?(?:show|turn up|arrive)|not turn up|never (?:show(?:s)? up|arrive(?:d)?|turn(?:s)? up)|keeps? promising to (?:visit|come|arrive)|promised to (?:visit|come) but (?:never )?(?:came|arrived))\b/i,
  "Late Arrival": /\b(?:arrived? (?:\w+\s+){0,2}late|came (?:\w+\s+){0,2}late|reached late|late arrival|delayed arrival|arrival was delayed|running late|not on time|after the (?:promised|scheduled|expected) time|came after (?:the )?(?:promised|scheduled|expected) time|(?:technician|professional|provider|person) was late)\b/i,
  "Poor Work Quality": /\b(?:poor|bad|worst|terrible|horrible)\s+(?:quality|work|cleaning|service|workmanship|result|finish)\b|\b(?:quality|work|cleaning|service|workmanship|result|finish)\b[^.!?;]{0,45}\b(?:poor|bad|worst|terrible|horrible)\b|\b(?:left dirty|not clean|not cleaned|did not clean|didn't clean|stain(?:s|ed)?|unfinished work|incomplete work|missed areas)\b/i,
  "Incomplete Work": /\b(?:incomplete|unfinished|not completed|left .* undone|did not complete|didn't complete|not finished)\b/i,
  "Refund Refused": /\b(?:refund|reimburse\w*)\b[^.!?;]{0,70}\b(?:refus\w*|denied|not possible|cannot|can't|won't|not provided|not given)\b|\b(?:refus\w*|denied|not possible)\b[^.!?;]{0,70}\b(?:refund|reimburse\w*)\b/i,
  "Refund Delay": /\b(?:refund|reimburse\w*)\b[^.!?;]{0,70}\b(?:delay\w*|pending|not received|not credited|waiting|taking too long)\b|\b(?:delay\w*|pending|not received|not credited|waiting)\b[^.!?;]{0,70}\b(?:refund|reimburse\w*)\b/i,
  "Poor Support Handling": /\b(?:support|customer care|helpline|agent|representative|chatbot)\b[^.!?;]{0,70}\b(?:rude|refus\w*|unresponsive|ignored|not helpful|ended the call|no response|poor|unprofessional)\b|\b(?:rude|unresponsive|ignored|not helpful|ended the call|no response|poor support)\b[^.!?;]{0,70}\b(?:support|customer care|helpline|agent|representative|chatbot)\b/i,
  "Rude Behaviour": /\b(?:rude|impolite|unprofessional|misbehav\w*|disrespect\w*|attitude)\b/i,
  "Unprofessional Behaviour": /\b(?:unprofessional|untrained|unskilled|rude|misbehav\w*|disrespect\w*)\b/i,
  "App Malfunction": /\b(?:app|application|website|platform)\b(?:\s+\w+){0,4}\s+\b(?:not working|doesn't work|does not work|would not load|wouldn't load|will not load|won't load|takes? (?:a lot of )?time to load|slow to load|crash(?:ed|es|ing)?|freez(?:e|es|ing)|bug(?:gy|s)?|error(?:s)?|glitch(?:es)?|fail(?:ed|s|ure)?|could not open|couldn't open|unable to open|failed to open|did not open|didn't open|not responding)\b|\b(?:not working|doesn't work|does not work|would not load|wouldn't load|will not load|won't load|takes? (?:a lot of )?time to load|slow to load|crash(?:ed|es|ing)?|freez(?:e|es|ing)|bug(?:gy|s)?|error(?:s)?|glitch(?:es)?|fail(?:ed|s|ure)?|could not open|couldn't open|unable to open|failed to open|did not open|didn't open|not responding)\b(?:\s+\w+){0,4}\s+\b(?:app|application|website|platform)\b/i,
  "Ease of Use": /\b(?:easy|easily|ease|simple|convenient|convenience|smooth|hassle[- ]free)\b/i,
  "Transparent Pricing": /\b(?:transparent|upfront|clear pricing|pricing is clear|price was clearly explained|explained the price|clear quote|upfront quote)\b/i,
  "Property Damage": /\b(?:damage|damaged|broke|broken|scratch|scratched|cracked|dent(?:ed)?)\b/i,
  "Injury": /\b(?:injur\w*|burn\w*|hospital|electric shock|shock hazard)\b/i,
  "Repeated Failure": /\b(?:twice|again and again|multiple times|repeatedly|second time|third time|fourth time|\d+(?:st|nd|rd|th) time)\b/i,
  "Excellent Service": /\b(?:excellent|wonderful|amazing|perfect|outstanding|satisfied|happy with the service|great experience)\b/i,
  "Average Service": /\b(?:okay|average|fine|decent|satisfactory)\b/i,
  "General Experience": /\S+/,
  "Unreliable Service": /\b(?:unreliable|unreliab|inconsistent|cannot rely|can't rely|not dependable|not reliable|deteriorat\w*)\b/i,
  "Service Unavailability": /\b(?:unavailable|no slots?|wait[ -]?list|cannot book|can't book|unable to book|service is not available)\b/i,
  "Booking Confirmation Failure": /\b(?:not confirmed|no confirmation|confirmation (?:was )?not received|booking (?:was )?not confirmed|payment.{0,35}not confirmed)\b/i,
  "Booking Flow / Location Issue": /\b(?:address error|wrong location|location (?:error|issue|incorrect)|cannot book|can't book|unable to book|booking flow)\b/i,
  "Incomplete Service": /\b(?:incomplete|unfinished|not completed|left .* undone|did not complete|didn't complete|not finished|booked task.{0,35}(?:not done|left))\b/i,
  "Unresolved Service": /\b(?:unresolved|no resolution|not resolved|issue remains|problem remains|no response|not addressed|not fixed)\b/i,
  "Unresolved Service Failure": /\b(?:unresolved|no resolution|not resolved|issue remains|problem remains|no response|not addressed|not fixed)\b/i,
  "Unresolved Complaints": /\b(?:complaint|complaints|complained)\b[^.!?;]{0,90}\b(?:unresolved|no response|no resolution|not addressed|ignored)\b|\b(?:unresolved|no response|no resolution|not addressed|ignored)\b[^.!?;]{0,90}\b(?:complaint|complaints|complained)\b/i,
  "Unresolved Customer Support": /\b(?:support|customer care|helpline|agent|representative)\b[^.!?;]{0,90}\b(?:unresolved|no response|no resolution|not addressed|ignored)\b/i,
  "Unresolved Issues with Support Staff": /\b(?:support|customer care|helpline|agent|representative)\b[^.!?;]{0,90}\b(?:unresolved|no response|no resolution|not addressed|ignored|misunderstood)\b/i,
  "Support Handling is Poor": /\b(?:support|customer care|helpline|agent|representative)\b[^.!?;]{0,70}\b(?:poor|rude|refus|unresponsive|ignored|not helpful|no response|ended the call)\b/i,
  "Slow and Unresponsive Customer Support": /\b(?:support|customer care|helpline|agent|representative)\b[^.!?;]{0,70}\b(?:slow|unresponsive|no response|not responding|ignored|delayed)\b/i,
  "Praise for the specific support representative": /\b(?:support|customer care|agent|representative|executive)\b[^.!?;]{0,70}\b(?:helpful|polite|courteous|resolved|prompt|supportive|excellent|good)\b/i,
  "Support Praise": /\b(?:support|customer care|agent|representative|executive)\b[^.!?;]{0,70}\b(?:helpful|polite|courteous|resolved|prompt|supportive|excellent|good)\b/i,
  "AI Agent Misunderstanding": /\b(?:ai|bot|chatbot|automated agent|virtual assistant)\b[^.!?;]{0,70}\b(?:misunderstood|misinterpret|wrong answer|irrelevant|failed to understand|did not understand)\b|\b(?:misunderstood|misinterpret|wrong answer|irrelevant|failed to understand|did not understand)\b[^.!?;]{0,70}\b(?:ai|bot|chatbot|automated agent|virtual assistant)\b/i,
  "Fraud": /\b(?:fraud|fraudulent|scam|scammed|dupe|duped|cheat|cheated|fake)\b/i,
  "Mixed Experience": /\b(?:but|however|although|though|yet|whereas)\b/i
};
const subthemeNegationPatterns = {
  "Late Arrival": /\b(?:not|never|wasn't|was not|isn't|is not|didn't|did not)\s+(?:arrive|come|reach|running|late|delayed)\b|\b(?:not|never)\s+(?:late|delayed)\b/i,
  "Professional No-Show": /\b(?:not|never)\s+(?:a\s+)?no[- ]?show\b|\b(?:did not|didn't)\s+fail to (?:show|arrive|turn up)\b/i,
  "App Malfunction": /\b(?:app|application|website|platform)\b[^.!?;]{0,35}\b(?:did not|didn't|does not|doesn't|was not|wasn't)\s+(?:crash|freeze|fail|stop working|show an error)\b/i,
  "Price Increase": /\b(?:price|prices|pricing|cost|costs|rate|rates|charge|charges)\b[^.!?;]{0,45}\b(?:did not|didn't|does not|doesn't|has not|hasn't)\s+(?:increase|go up|rise|rise up|hike)\b/i,
  "Unexpected Charges": /\b(?:no|without)\s+(?:unexpected|extra|additional|hidden|unexplained|surprise)\s+(?:charge|charges|fee|fees|cost|costs|amount|payment|tax|taxes)\b/i,
  "Poor Work Quality": /\b(?:not|never|wasn't|was not|isn't|is not)\s+(?:poor|bad|terrible|horrible)\s+(?:quality|work|cleaning|service|workmanship|result|finish)\b/i,
  "Refund Refused": /\brefund\b[^.!?;]{0,35}\b(?:was not|wasn't|is not|isn't|not)\s+(?:refused|denied)\b/i,
  "Rude Behaviour": /\b(?:not|never|wasn't|was not|isn't|is not)\s+(?:rude|impolite|unprofessional|disrespectful)\b/i,
  "Unprofessional Behaviour": /\b(?:not|never|wasn't|was not|isn't|is not)\s+(?:rude|impolite|unprofessional|disrespectful|untrained)\b/i,
  "Unresolved Repair": /\b(?:not|never|wasn't|was not|isn't|is not)\s+unresolved\b/i
};
const subthemeNegationIssue = (subtheme, text) => {
  const pattern = subthemeNegationPatterns[subtheme];
  return pattern && pattern.test(text) ? "Subtheme conflicts with explicit negation in review: " + subtheme : "";
};
const subthemeEvidenceIssue = (subtheme, reviewText) => {
  const text = normText(reviewText);
  const pattern = subthemeEvidencePatterns[subtheme];
  if (!pattern) return "";
  const negationIssue = subthemeNegationIssue(subtheme, text);
  if (negationIssue) return negationIssue;
  if (subtheme === "Mixed Experience") {
    const positive = /\b(?:good|great|easy|helpful|polite|excellent|smooth|satisfied|happy|convenient|book(?:ed)? again|use again|recommend)\b/i.test(text);
    const negative = /\b(?:poor|bad|terrible|horrible|rude|unresolved|unsuccessful|late|cancelled|canceled|failed|not good|not helpful|not great|never use|do not use|don't use)\b/i.test(text);
    return positive && negative && pattern.test(text) ? "" : "Subtheme is not supported by review text: " + subtheme;
  }
  if (subtheme === "Excellent Service" && /\b(?:not|never|don't|dont|didn't|did not|wasn't|was not|isn't|is not|not really)\s+(?:very\s+)?(?:excellent|wonderful|amazing|perfect|outstanding|satisfied|happy|great)\b/i.test(text)) {
    return "Subtheme is not supported by review text: " + subtheme;
  }
  return !pattern.test(text) ? "Subtheme is not supported by review text: " + subtheme : "";
};
// For recognised subthemes, the quotation must itself contain the evidence
// pattern, not merely be some unrelated exact substring from the same review.
// Unknown/free-form subthemes are not guessed at by this deterministic check.
const quoteRelevanceIssue = (subtheme, quote) => {
  const pattern = subthemeEvidencePatterns[subtheme];
  if (!quote || quote === "Not mentioned") return "";
  if (!pattern) return "Quote relevance cannot be machine-verified for free-form subtheme: " + subtheme;
  const negationIssue = subthemeNegationIssue(subtheme, quote);
  if (negationIssue) return "Quote conflicts with explicit negation for assigned subtheme: " + subtheme;
  if (subtheme === "Mixed Experience") {
    const positive = /\b(?:good|great|easy|helpful|polite|excellent|smooth|satisfied|happy|convenient|book(?:ed)? again|use again|recommend)\b/i.test(quote);
    const negative = /\b(?:poor|bad|terrible|horrible|rude|unresolved|unsuccessful|late|cancelled|canceled|failed|not good|not helpful|not great|never use|do not use|don't use)\b/i.test(quote);
    return positive && negative && pattern.test(quote) ? "" : "Quote does not itself support the assigned subtheme: " + subtheme;
  }
  if (subtheme === "Excellent Service" && /\b(?:not|never|don't|dont|didn't|did not|wasn't|was not|isn't|is not|not really)\s+(?:very\s+)?(?:excellent|wonderful|amazing|perfect|outstanding|satisfied|happy|great)\b/i.test(quote)) {
    return "Quote does not support the assigned subtheme: " + subtheme;
  }
  return pattern.test(quote) ? "" : "Quote does not itself support the assigned subtheme: " + subtheme;
};
const quoteRelevanceIsUnverifiable = (subtheme) => !subthemeEvidencePatterns[subtheme];
// Sentiment is interpretive, so only CLEAR contradictions are flagged, and only for human review. The model's label
// is never overwritten. A review is "clearly positive-only" when it has strong praise and no negation, contrast,
// complaint, suggestion or problem wording at all; "clearly negative-only" when it has strong complaint wording
// (two or more markers, or one marker without contrast wording) and no praise or negated-complaint wording
// ("not bad", "no issues"). Everything else (mixed, sarcastic,
// negated, historical, ambiguous) is left to the model and the human reviewer.
const POSITIVE_MARKERS = /\b(?:excellent|amazing|awesome|wonderful|fantastic|superb|outstanding|perfect(?:ly)?|great|love[ds]?|best|brilliant|satisfied|happy|pleased|delighted|thank(?:s| you)|recommend\w*|helpful|easy to use|user[- ]friendly|smooth|seamless|hassle[- ]free|convenient|good|nice|10\s*\/\s*10|5\s*\/\s*5|five stars?)\b/i;
const NEGATION_CONTRAST_OR_COMPLAINT = /\b(?:not|no|never|none|nothing|nobody|neither|nor|without|hardly|barely|cannot|can't|cant|don't|dont|doesn't|doesnt|didn't|didnt|isn't|wasn't|won't|wouldn't|couldn't|shouldn't|aren't|weren't|haven't|hasn't|hadn't|but|however|although|though|yet|except|despite|unfortunately|sadly|wish|should|improve\w*|suggest\w*|issues?|problems?|complain\w*|disappoint\w*|delay\w*|late|cancel\w*|refund\w*|rude|poor|bad|worst|terrible|horrible|pathetic|waste\w*|worse|fraud|scam\w*|cheat\w*|unprofessional|slow|expensive|overpriced|overcharg\w*|damag\w*|broken|unresolved|fail\w*|wrong)\b/i;
const NEGATIVE_MARKERS = /\b(?:worst|terrible|horrible|horrid|awful|pathetic|useless|unacceptable|disappoint\w*|rude|unprofessional|fraud|scam\w*|cheat\w*|unresolved|refus\w*|cancel\w*|no[- ]?show|(?:did not|didn't|never)\s+(?:show|turn)\s*up|overcharg\w*|waste\w*|poor|bad|not (?:fixed|resolved|working|happy|satisfied|good)|ignored|harass\w*|damag\w*|broke\w*|stole\w*)\b/i;
const CONTRAST_OR_PRAISE = /\b(?:but|however|although|though|yet|except|despite|at least|on the other hand)\b/i;
const NEGATED_COMPLAINT = /\b(?:not|no|never|without|nothing|hardly)\s+(?:\w+\s+){0,2}(?:bad|poor|rude|late|terrible|horrible|worst|issues?|problems?|complaints?|delays?|damag\w*|disappoint\w*|cancel\w*|unprofessional)\b/i;
const sentimentContradiction = (sentiment, reviewText) => {
  if (!hasLatin(reviewText)) return "";
  const text = normaliseApostrophes(normText(reviewText));
  const clearlyPositiveOnly = POSITIVE_MARKERS.test(text) && !NEGATION_CONTRAST_OR_COMPLAINT.test(text);
  // Contrast words ("however", "although") appear in plain complaint narratives too, so they only block the check when
  // the complaint evidence is thin (a single marker). With no praise wording at all and two or more complaint markers
  // the review is treated as negative-only.
  const negativeHits = (text.match(new RegExp(NEGATIVE_MARKERS.source, "gi")) || []).length;
  const clearlyNegativeOnly = negativeHits >= 1 && !POSITIVE_MARKERS.test(text) && !NEGATED_COMPLAINT.test(text) &&
    (negativeHits >= 2 || !CONTRAST_OR_PRAISE.test(text));
  if (sentiment === "Negative" && clearlyPositiveOnly) {
    return "Sentiment contradiction: the review is clearly positive-only but the model labelled it Negative; human review required";
  }
  if (sentiment === "Positive" && clearlyNegativeOnly) {
    return "Sentiment contradiction: the review is clearly negative-only but the model labelled it Positive; human review required";
  }
  return "";
};

// High-risk events must literally exist in the review before an optional field may state them. This is applied on
// top of the concept-overlap grounding, so a fabricated repair, refund, cancellation, rude professional, damage,
// no-show or subscription/renewal event is blanked even when it shares generic words with the review.
const EVENT_FAMILIES = [
  ["cancellation", /\bcancel\w*/i, (t) => /\bcancel\w*/i.test(t)],
  ["refund", /\b(?:refund\w*|reimburs\w*)\b/i, (t) => /\b(?:refund\w*|reimburs\w*)\b/i.test(t)],
  ["repair or fix", /\b(?:repair\w*|fix\w*|unresolved)\b/i, (t) => /\b(?:repair\w*|fix\w*|unresolved)\b/i.test(t)],
  ["rude or unprofessional conduct", /\b(?:rude\w*|unprofessional|impolite|misbehav\w*|disrespect\w*)\b/i, (t) => /\b(?:rude\w*|unprofessional|impolite|misbehav\w*|disrespect\w*)\b/i.test(t)],
  ["damage", /\b(?:damag\w*|broke\w*|scratch\w*)\b/i, (t) => /\b(?:damag\w*|broke\w*|scratch\w*)\b/i.test(t)],
  ["no-show", /\bno[- ]?show\b|\b(?:did not|didn't|never)\s+(?:show|turn)\s*up\b/i, (t) => /\bno[- ]?show\b|\b(?:did not|didn't|never)\s+(?:show|turn)\s*up\b/i.test(t)],
  ["subscription", SUBSCRIPTION_WORDS, (t) => hasSubscriptionContext(t)],
  ["renewal", RENEWAL_WORDS, (t) => RENEWAL_WORDS.test(t)],
  ["support refusal", /\b(?:refus\w*|ended the call|hung up|unresponsive)\b/i, (t) => /\b(?:refus\w*|ended the call|hung up|unresponsive|ignored)\b/i.test(t)]
];
const unsupportedEventClaim = (value, reviewText) => {
  const claim = normaliseApostrophes(normText(value));
  const source = normaliseApostrophes(normText(reviewText));
  for (const [label, fieldPattern, reviewTest] of EVENT_FAMILIES) {
    if (fieldPattern.test(claim) && !reviewTest(source)) return label;
  }
  return "";
};

// Link each model response only through unambiguous n8n pairedItem metadata.
// Array position and the model-echoed reviewId are not independent proof of source identity.
const resolveLink = (item, position) => {
  const pi = item.pairedItem;
  let idx = null;
  const validInput = (value) => value === undefined || value === 0;
  if (Number.isInteger(pi)) idx = pi; // retained for n8n-compatible single-index metadata
  else if (pi && typeof pi === "object" && !Array.isArray(pi) && Number.isInteger(pi.item) && validInput(pi.input)) idx = pi.item;
  else if (Array.isArray(pi) && pi.length === 1 && pi[0] && typeof pi[0] === "object" && Number.isInteger(pi[0].item) && validInput(pi[0].input)) idx = pi[0].item;
  if (idx !== null && idx >= 0 && idx < originalReviews.length) {
    return { index: idx, method: "pairedItem", note: idx === position ? "" : "n8n pairedItem link (" + idx + ") differs from array position (" + position + "); pairedItem used" };
  }
  return { index: null, method: "unavailable", note: "No unambiguous n8n pairedItem link; response quarantined rather than matched by array position" };
};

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

  // ---- 1. Pair this model response with its original review (never trust position alone) ----
  const link = resolveLink(item, index);
  const sourceRow = link.index === null ? null : originalReviews[link.index];
  const source = sourceRow?.json || {};
  const sourceId = String(source.reviewId ?? "").trim();
  const echoedId = result && result.reviewId !== undefined && result.reviewId !== null ? String(result.reviewId).trim() : "";
  const warnings = [];
  if (link.note) warnings.push(link.note);
  let pairingIssue = "";
  if (!sourceRow && result) {
    pairingIssue = link.method === "unavailable" ? link.note : "No original review exists at linked position " + link.index;
  } else if (result) {
    if (!echoedId) {
      pairingIssue = "Model response did not return the required reviewId";
    } else if (echoedId !== sourceId) {
      const elsewhere = originalReviews.findIndex((row) => String(row?.json?.reviewId ?? "").trim() === echoedId);
      pairingIssue = "Returned reviewId \"" + echoedId + "\" does not match the linked original review \"" + sourceId + "\"" +
        (elsewhere >= 0 ? " (it belongs to original item " + elsewhere + ")" : " (it matches no original review)");
    }
  }

  const rowBase = {
    reviewId: source.reviewId || source.id || (sourceRow ? index + 1 : "UNPAIRED-" + (index + 1)),
    reviewText: source.reviewText || "",
    source: source.source || "",
    date: source.date || "",
    reviewUrl: source.reviewUrl || "",
    rating: source.rating ?? ""
  };

  if (pairingIssue) {
    // Quarantine: nothing the model returned is written against any review. The raw text stays internal only.
    const message = "Pairing error: " + pairingIssue;
    return { json: {
      ...rowBase,
      theme: "Not mentioned", subtheme: "Not mentioned", sentiment: "Not mentioned",
      customerNeed: "Not mentioned", expectation: "Not mentioned", trigger: "Not mentioned",
      painPoint: "Not mentioned", experience: "Not mentioned",
      repeatBookingImpact: "Unclear", repeatBookingReason: "Not mentioned", nonReturnSignal: "Not mentioned", returnBehaviour: "Not mentioned",
      alternative: "Not mentioned", unmetNeed: "Not mentioned", segmentContext: "Not mentioned",
      severity: 0, opportunityScore: null, quote: "Not mentioned", confidence: "Low",
      // Reported as Incomplete so the unchanged Bias Analysis / Aggregate nodes exclude it from every valid count.
      analysisStatus: "Incomplete",
      pairingStatus: "Pairing error",
      pairingMethod: link.method,
      echoedReviewId: echoedId,
      auditWarnings: warnings.join("; "),
      parseError: message,
      rawLLMResponse: raw,
      humanReviewFlag: "Review - " + message
    }};
  }

  // ---- 2. Core-field validation (any defect => Incomplete) ----
  const missingCore = result ? coreKeys.filter((key) => !(key in result)) : coreKeys;
  const missingOptional = result ? optionalKeys.filter((key) => !(key in result)) : [];
  const missingDerived = result ? derivedKeys.filter((key) => !(key in result)) : [];
  if (missingOptional.length) warnings.push("Optional fields missing from model output and normalised to Not mentioned: " + missingOptional.join(", "));
  if (missingDerived.length) warnings.push("Model omitted fields that this node recomputes deterministically: " + missingDerived.join(", "));

  const reviewText = String(source.reviewText ?? "");
  const modelQuote = textValue(result?.quote);
  const quoteVerified = Boolean(result) && modelQuote !== "Not mentioned" && quoteIsVerbatim(modelQuote, reviewText);
  const themeResult = normaliseTheme(result?.theme);
  const sentimentResult = normaliseSentiment(result?.sentiment);
  const sentiment = sentimentResult.value;
  const taxonomy = reconcileTaxonomy(themeResult.value, normaliseSubtheme(result?.subtheme), reviewText);
  const theme = taxonomy.theme;
  const subtheme = taxonomy.subtheme;
  const quoteSemanticIssue = quoteVerified ? quoteRelevanceIssue(subtheme, modelQuote) : "";
  const quoteRelevanceUnverifiable = quoteVerified && quoteRelevanceIsUnverifiable(subtheme);
  const quoteAccepted = quoteVerified && (!quoteSemanticIssue || quoteRelevanceUnverifiable);
  // Exact source text may be retained for human review when a free-form
  // subtheme has no deterministic relevance rule; it is never marked Valid.
  // A known subtheme with an unrelated quote has that quote discarded.
  const quote = quoteAccepted ? modelQuote : "Not mentioned";

  // ---- 3. Optional analytic fields: ground each one; blank (never invalidate) when unsupported ----
  const grounded = {};
  const fieldStats = { grounded: 0, rejected: [], unverifiable: [] };
  for (const key of optionalKeys) {
    const cleanedValue = cleanField(result?.[key]);
    let g = key === "trigger"
      ? groundTriggerCheck(cleanedValue, reviewText)
      : groundCheck(cleanedValue, reviewText);
    if (g.status === "grounded") {
      const unsupportedEvent = unsupportedEventClaim(g.text, reviewText);
      if (unsupportedEvent) g = { text: "Not mentioned", status: "rejected", event: unsupportedEvent };
    }
    grounded[key] = g.text;
    if (g.status === "grounded") fieldStats.grounded++;
    else if (g.status === "rejected") {
      fieldStats.rejected.push(key);
      warnings.push("Unsupported optional field '" + key + "' replaced with Not mentioned" +
        (g.event ? " (claims a " + g.event + " event absent from the review)" : "") +
        ". Model value: " + normText(result?.[key]).slice(0, 160));
    } else if (g.status === "unverifiable") fieldStats.unverifiable.push(key);
  }
  const unmetNeed = grounded.unmetNeed;
  const repeat = repeatImpact(reviewText);
  const severity = deterministicSeverity(reviewText);
  const opportunity = deterministicOpportunity(severity, reviewText, unmetNeed);

  // ---- 4. Collect validation issues. Only core defects (plus non-verifiable text) can make a record Incomplete ----
  const validationIssues = [];
  if (missingCore.length) validationIssues.push("Missing core fields: " + missingCore.join(", "));
  const coreArtifacts = result ? coreKeys.filter((key) => isArtifact(result[key])) : [];
  if (coreArtifacts.length) validationIssues.push("Placeholder or processing artifact values in core fields: " + coreArtifacts.join(", "));
  const optionalArtifacts = result ? [...optionalKeys, ...derivedKeys].filter((key) => isArtifact(result[key])) : [];
  if (optionalArtifacts.length) warnings.push("Placeholder values in non-core fields were discarded: " + optionalArtifacts.join(", "));
  if (result && expectedKeys.every((key) => String(result[key]) === String(defaultOutput[key]))) {
    validationIssues.push("Suspicious default-value echo");
  }
  if (result && modelQuote === "Not mentioned") {
    validationIssues.push("Quote missing or empty");
  } else if (result && !quoteVerified) {
    validationIssues.push("Quote not verified as one exact continuous source substring; discarded");
  } else if (result && quoteSemanticIssue) {
    validationIssues.push(quoteSemanticIssue + (quoteRelevanceUnverifiable ? "; human review required" : "; discarded"));
  }
  if (result && !themeResult.valid) validationIssues.push(themeResult.issue);
  if (result && !sentimentResult.valid) validationIssues.push(sentimentResult.issue);
  if (result && subtheme === "Not mentioned") validationIssues.push("Subtheme missing or empty");
  if (result && subtheme !== "Not mentioned") {
    const subthemeIssue = subthemeEvidenceIssue(subtheme, reviewText);
    if (subthemeIssue) validationIssues.push(subthemeIssue);
  }
  if (result && sentimentResult.valid) {
    const contradiction = sentimentContradiction(sentiment, reviewText);
    if (contradiction) validationIssues.push(contradiction);
  }
  if (result && fieldStats.unverifiable.length) validationIssues.push("Analytic fields cannot be machine-verified against non-Latin review text: " + fieldStats.unverifiable.join(", "));

  const analysisStatus = !result ? "Parse failed" : (validationIssues.length ? "Incomplete" : "Valid");
  // Confidence is derived from validated evidence only; the model's own confidence label is not used.
  let confidence = "Low";
  if (analysisStatus === "Valid") confidence = (fieldStats.rejected.length === 0 && fieldStats.grounded >= 2) ? "High" : "Medium";
  if (validationIssues.length) parseError = validationIssues.join("; ");
  const humanReview = analysisStatus !== "Valid" || confidence === "Low" || theme === "Not mentioned";

  return { json: {
    ...rowBase,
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
    // Internal audit fields: not mapped to any Google Sheets column.
    pairingStatus: "Verified",
    pairingMethod: link.method,
    echoedReviewId: echoedId,
    auditWarnings: warnings.join("; "),
    parseError,
    rawLLMResponse: raw,
    humanReviewFlag: humanReview
      ? (analysisStatus !== "Valid"
        ? "Review - " + analysisStatus + (parseError ? ": " + parseError : "")
        : "Review - Low confidence or missing evidence")
      : ""
  }};
});
