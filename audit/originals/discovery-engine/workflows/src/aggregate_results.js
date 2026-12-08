const groups = {};

const normText = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
const normKey = (v) => normText(v).toLowerCase();
const isPlaceholder = (v) => /^\s*REPLACE\s*$/i.test(String(v ?? ""));
const isRepeatArtifact = (v) => /^\s*REPEAT:/i.test(String(v ?? ""));
const isArtifact = (v) => isPlaceholder(v) || isRepeatArtifact(v);
const addUnique = (arr, value) => {
  const text = normText(value);
  if (!text || text === "Not mentioned" || isArtifact(text)) return;
  if (!arr.includes(text)) arr.push(text);
};
const addLabeledUnique = (arr, label, value) => {
  if (isArtifact(value)) return;
  const text = normText(value);
  if (!text || text === "Not mentioned") return;
  const entry = label + text;
  if (!arr.includes(entry)) arr.push(entry);
};
const addExactUnique = (arr, value) => {
  if (typeof value !== "string" || value.length === 0 || value === "Not mentioned" || isArtifact(value)) return;
  if (!arr.includes(value)) arr.push(value);
};
const normalizeLineEndings = (v) => String(v ?? "").replace(/\r\n/g, "\n");
const quoteIsVerbatim = (quote, reviewText) => {
  const q = normalizeLineEndings(quote);
  const t = normalizeLineEndings(reviewText);
  return q.length > 0 && t.includes(q);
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
  "late": "Late Arrival",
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
};
const themeAliasEntries = Object.entries(themeAliases).sort((a, b) => b[0].length - a[0].length);
const subthemeAliasEntries = Object.entries(subthemeAliases).sort((a, b) => b[0].length - a[0].length);
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const phraseIn = (text, phrase) => {
  const haystack = normKey(text);
  const needle = normKey(phrase);
  if (!haystack || !needle) return false;
  return new RegExp("(^|[^a-z0-9])" + escapeRegExp(needle) + "([^a-z0-9]|$)", "i").test(haystack);
};
const mapLookup = (entries, value) => {
  for (const [alias, canonical] of entries) {
    if (phraseIn(value, alias)) return canonical;
  }
  return "";
};
const canonicalTheme = (value) => {
  if (isArtifact(value)) return "Not mentioned";
  const text = normText(value);
  if (!text) return "Not mentioned";
  const mapped = mapLookup(themeAliasEntries, text);
  return mapped || text;
};
const canonicalSubtheme = (value) => {
  if (isArtifact(value)) return "Not mentioned";
  const text = normText(value);
  if (!text) return "Not mentioned";
  return mapLookup(subthemeAliasEntries, text) || text;
};

for (const item of items) {
  const j = item.json;
  if (String(j.analysisStatus ?? "") !== "Valid") continue;

  const themeDisplay = canonicalTheme(j.theme);
  if (!themeDisplay || normKey(themeDisplay) === "not mentioned") continue;
  const subthemeDisplay = canonicalSubtheme(j.subtheme) || "Not mentioned";
  const key = normKey(themeDisplay) + " | " + normKey(subthemeDisplay);

  if (!groups[key]) {
    groups[key] = {
      theme: themeDisplay,
      subtheme: subthemeDisplay,
      mentions: 0, negative: 0, positive: 0, neutral: 0,
      opportunityTotal: 0, opportunityCount: 0,
      severityTotal: 0, severityCount: 0,
      needs: [], expectations: [], painPoints: [], unmetNeeds: [],
      returnSignals: [], alternatives: [], quotes: []
    };
  }

  const g = groups[key];
  g.mentions++;

  const sentiment = normKey(j.sentiment);
  if (sentiment.includes("negative")) g.negative++;
  else if (sentiment.includes("positive")) g.positive++;
  else g.neutral++;

  const opportunity = Number(j.opportunityScore);
  if (Number.isFinite(opportunity) && opportunity >= 1 && opportunity <= 5) {
    g.opportunityTotal += opportunity;
    g.opportunityCount++;
  }

  const severity = Number(j.severity);
  if (j.severity !== "" && j.severity !== null && j.severity !== undefined &&
      Number.isFinite(severity) && severity >= 0 && severity <= 5) {
    g.severityTotal += severity;
    g.severityCount++;
  }

  addUnique(g.needs, j.customerNeed);
  addUnique(g.expectations, j.expectation);
  addUnique(g.painPoints, j.painPoint);
  addUnique(g.unmetNeeds, j.unmetNeed);
  addUnique(g.alternatives, j.alternative);
  addLabeledUnique(g.returnSignals, "Return behaviour: ", j.returnBehaviour);
  addLabeledUnique(g.returnSignals, "Return reason: ", j.repeatBookingReason);
  addLabeledUnique(g.returnSignals, "Non-return signal: ", j.nonReturnSignal);

  if (quoteIsVerbatim(j.quote, j.reviewText) && g.quotes.length < 3) {
    addExactUnique(g.quotes, j.quote);
  }
}

return Object.values(groups).map((g) => {
  const averageOpportunity = g.opportunityCount ? g.opportunityTotal / g.opportunityCount : 0;
  return { json: {
    Theme: g.theme,
    Subtheme: g.subtheme,
    Mentions: g.mentions,
    NegativeMentions: g.negative,
    PositiveMentions: g.positive,
    NeutralMentions: g.neutral,
    AverageSeverity: g.severityCount ? (g.severityTotal / g.severityCount).toFixed(2) : "Not captured",
    ThemePriorityScore: (g.mentions * averageOpportunity).toFixed(2),
    CustomerNeeds: g.needs.join(" | "),
    CustomerExpectations: g.expectations.join(" | "),
    PainPoints: g.painPoints.join(" | "),
    UnmetNeeds: g.unmetNeeds.join(" | "),
    ReturnBookingSignals: g.returnSignals.join(" | "),
    Alternatives: g.alternatives.join(" | "),
    SampleQuotes: g.quotes.join(" | "),
    AverageOpportunityScore: averageOpportunity.toFixed(2)
  }};
}).sort((a, b) =>
  b.json.Mentions - a.json.Mentions ||
  a.json.Theme.localeCompare(b.json.Theme) ||
  a.json.Subtheme.localeCompare(b.json.Subtheme)
);
