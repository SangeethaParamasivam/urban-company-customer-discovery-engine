const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const SRC = path.join(__dirname, "..", "src");
const load = (name) => fs.readFileSync(path.join(SRC, name), "utf8");
const run = (code, items, dollar) => new Function("items", "$", code)(items, dollar || (() => ({ all: () => [] })));

const makeLlm = (overrides) => ({
  json: {
    text: JSON.stringify({
      theme: "Service Experience",
      subtheme: "Unresolved Repair",
      sentiment: "Negative",
      customerNeed: "Not mentioned",
      expectation: "Not mentioned",
      trigger: "Not mentioned",
      painPoint: "Not mentioned",
      experience: "Not mentioned",
      repeatBookingImpact: "Unclear",
      repeatBookingReason: "Not mentioned",
      nonReturnSignal: "Not mentioned",
      returnBehaviour: "Not mentioned",
      alternative: "Not mentioned",
      unmetNeed: "Not mentioned",
      segmentContext: "Not mentioned",
      severity: 3,
      opportunityScore: 3,
      quote: "The service was late",
      confidence: "High",
      ...overrides,
    }),
  },
});

const makeSource = (reviewText, overrides) => ({
  json: {
    reviewId: "r1",
    reviewText,
    source: "Google Play Store",
    date: "2026-01-01",
    reviewUrl: "",
    rating: 1,
    ...overrides,
  },
});

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

test("Workflow keeps the 600-item cap, duplicate key, InstaHelp filter and output schemas", () => {
  const workflowPath = path.join(__dirname, "..", "Urban Company Customer Discovery Engine FINAL - PART 1 COMPLETE.json");
  const workflow = JSON.parse(fs.readFileSync(workflowPath, "utf8"));
  const nodes = Object.fromEntries(workflow.nodes.map((node) => [node.name, node]));
  assert.strictEqual(nodes.Limit.parameters.maxItems, 600);
  assert.strictEqual(nodes["Remove Duplicates"].parameters.fieldsToCompare, "reviewId");
  const filterValues = nodes["Filter InstaHelp"].parameters.conditions.conditions.map((condition) => condition.rightValue.toLowerCase());
  for (const term of ["instahelp", "insta help", "insta-help", "insta maid", "insta-maid", "insta active", "insta-active"]) {
    assert.ok(filterValues.includes(term), `Missing quick-service exclusion: ${term}`);
  }
  const outputTabs = ["Evidence_Log", "Analysis_Results", "Bias_Analysis"];
  const schemaCounts = Object.fromEntries(workflow.nodes
    .filter((node) => node.type === "n8n-nodes-base.googleSheets" && outputTabs.includes(node.parameters.sheetName?.cachedResultName))
    .map((node) => [node.parameters.sheetName.cachedResultName, node.parameters.columns.schema.length]));
  assert.strictEqual(schemaCounts.Evidence_Log, 25);
  assert.strictEqual(schemaCounts.Analysis_Results, 16);
  assert.strictEqual(schemaCounts.Bias_Analysis, 7);
});

test("Clean Reviews extracts IDs, deduplicates generic URLs and excludes earnings calls", () => {
  const code = load("clean_reviews.js");
  const items = [
    { json: { Title: "Good", Review: "Nice work", "Review URL": "https://play.google.com/x?reviewId=gp-1", Source: "Google Play Store", Rating: "5", Date: "2026-01-01" } },
    { json: { Title: "TP one", Review: "First trustpilot review", "Review URL": "https://www.trustpilot.com/review/urbancompany.com", Source: "Trustpilot", Rating: "1", Date: "2026-01-02" } },
    { json: { Title: "TP two", Review: "Second trustpilot review", "Review URL": "https://www.trustpilot.com/review/urbancompany.com", Source: "Trustpilot", Rating: "2", Date: "2026-01-03" } },
    { json: { Title: "TP three", Review: "Third trustpilot review", "Review URL": "https://www.trustpilot.com/reviews/tp-specific", Source: "Trustpilot", Rating: "3", Date: "2026-01-04" } },
    { json: { Title: "Earnings", Review: "Investor transcript text", "Review URL": "", Source: "Earnings Call", Rating: "", Date: "2026-01-05" } },
    { json: { Title: "", Review: "   ", "Review URL": "", Source: "Google Play Store", Rating: "1", Date: "2026-01-06" } },
  ];
  const out = run(code, items);
  assert.strictEqual(out.length, 4, "expected four usable customer records");
  assert.strictEqual(out[0].json.reviewId, "gp-1");
  assert.notStrictEqual(out[1].json.reviewId, out[2].json.reviewId, "generic Trustpilot URLs must not collapse");
  assert.ok(out[1].json.reviewId.startsWith("hash_"));
  assert.strictEqual(out[3].json.reviewId, "tp-specific");
});

test("Parse Analysis recomputes repeat impact, severity and opportunity", () => {
  const code = load("parse_analysis.js");
  const cases = [
    { text: "I will definitely book again. The cleaning was excellent.", llm: { theme: "Service Experience", subtheme: "Excellent Service", sentiment: "Positive", severity: 0, opportunityScore: 1, quote: "The cleaning was excellent.", confidence: "High" }, impact: "Positive", severity: 0, opportunity: null },
    { text: "The technician was rude and the issue was unresolved. I will never book again.", llm: { theme: "Service Experience", subtheme: "Unresolved Repair", sentiment: "Negative", severity: 5, opportunityScore: 5, quote: "I will never book again.", confidence: "High" }, impact: "Negative", severity: 3, opportunity: null },
    { text: "I will book again for the cleaning. However, I will never use them for repairs again.", llm: { theme: "Service Experience", subtheme: "Mixed Experience", sentiment: "Mixed", severity: 4, opportunityScore: 4, quote: "I will book again for the cleaning.", confidence: "High" }, impact: "Mixed", severity: 0, opportunity: null },
    { text: "The cleaning was okay.", llm: { theme: "Service Experience", subtheme: "Average Service", sentiment: "Neutral", severity: 3, opportunityScore: 3, quote: "The cleaning was okay.", confidence: "High", repeatBookingImpact: "Negative" }, impact: "Unclear", severity: 0, opportunity: null },
    { text: "I am fed up with complaining about Urban Company.", llm: { quote: "I am fed up with complaining about Urban Company." }, impact: "Unclear", severity: 0, opportunity: null },
    { text: "6 km away I cannot come.", llm: { quote: "6 km away I cannot come." }, impact: "Unclear", severity: 0, opportunity: null },
    { text: "The wax burn caused an injury and I had to visit the doctor.", llm: { theme: "Trust & Safety", subtheme: "Injury", sentiment: "Negative", severity: 0, opportunityScore: 1, quote: "The wax burn caused an injury", confidence: "High" }, impact: "Unclear", severity: 4, opportunity: null },
    { text: "This is the third time the same problem happened.", llm: { theme: "Service Experience", subtheme: "Repeated Failure", sentiment: "Negative", severity: 0, opportunityScore: 1, quote: "This is the third time the same problem happened.", confidence: "High" }, impact: "Unclear", severity: 4, opportunity: null },
    { text: "They charged cancellation fees. This is robbery.", llm: { theme: "Pricing & Transparency", subtheme: "Unexpected Charges", sentiment: "Negative", severity: 5, opportunityScore: 5, quote: "They charged cancellation fees.", confidence: "High" }, impact: "Unclear", severity: 3, opportunity: null },
    { text: "The app is bleeding money and the charges are hidden.", llm: { theme: "Pricing & Transparency", subtheme: "Unexpected Charges", sentiment: "Negative", severity: 5, opportunityScore: 5, quote: "The app is bleeding money", confidence: "High" }, impact: "Unclear", severity: 3, opportunity: null },
  ];
  const sources = cases.map((c) => makeSource(c.text));
  const llms = cases.map((c) => makeLlm(c.llm));
  const out = run(code, llms, (name) => ({ all: () => (name === "Limit" ? sources : []) }));
  out.forEach((row, index) => {
    const expected = cases[index];
    assert.strictEqual(row.json.repeatBookingImpact, expected.impact, `impact case ${index}`);
    assert.strictEqual(row.json.severity, expected.severity, `severity case ${index}`);
    assert.strictEqual(row.json.opportunityScore, expected.opportunity, `opportunity case ${index}`);
    assert.strictEqual(row.json.analysisStatus, "Valid", `status case ${index}`);
  });
  assert.ok(out[0].json.repeatBookingReason.includes("book again"));
  assert.ok(out[1].json.nonReturnSignal.includes("never book again"));
  assert.ok(out[2].json.repeatBookingReason && out[2].json.nonReturnSignal);
  const conservativeTexts = [
    "I need work completed in order to move in.",
    "I am fed up with complaining about the app.",
    "I am fed up with Urban Company.",
    "6 km away I cannot come.",
    "I switched to a local provider instead."
  ];
  const conservativeSources = conservativeTexts.map((text) => makeSource(text));
  const conservativeLlms = conservativeTexts.map((text) => makeLlm({ quote: text }));
  const conservativeOut = run(code, conservativeLlms, (name) => ({ all: () => (name === "Limit" ? conservativeSources : []) }));
  assert.deepStrictEqual(conservativeOut.map((row) => row.json.repeatBookingImpact), ["Unclear", "Unclear", "Unclear", "Unclear", "Negative"]);
});

test("Parse Analysis severity respects explicit negation", () => {
  const code = load("parse_analysis.js");
  const cases = [
    "I was not injured and there was no safety hazard.",
    "The service was not bad and there were no hidden charges.",
    "There was not a safety hazard.",
    "The price has gone up again."
  ];
  for (const text of cases) {
    const out = run(code, [makeLlm({ quote: text })], (name) => ({ all: () => (name === "Limit" ? [makeSource(text)] : []) }))[0];
    assert.strictEqual(out.json.severity, 0, text);
  }
  const priceText = "The price increased without notice.";
  const price = run(code, [makeLlm({ quote: priceText })], (name) => ({ all: () => (name === "Limit" ? [makeSource(priceText)] : []) }))[0];
  assert.strictEqual(price.json.severity, 3);
});

test("Parse Analysis captures explicit urgent negative future reliance without claiming churn", () => {
  const code = load("parse_analysis.js");
  const text = "Don't rely on Urban Company if you need a service urgently.";
  const out = run(code, [makeLlm({ quote: text })], (name) => ({ all: () => (name === "Limit" ? [makeSource(text)] : []) }))[0];
  assert.strictEqual(out.json.repeatBookingImpact, "Negative");
  assert.ok(out.json.nonReturnSignal.includes("Don't rely on Urban Company"));
  assert.strictEqual(out.json.returnBehaviour, "Not mentioned");
  assert.strictEqual(out.json.opportunityScore, null);
});

test("Parse Analysis reconciles Ease of Use and Unresolved Repair to their main themes", () => {
  const code = load("parse_analysis.js");
  const easeText = "The app is easy to use and convenient.";
  const ease = run(code, [makeLlm({ theme: "Customer Support", subtheme: "Ease of Use", quote: easeText })], (name) => ({ all: () => (name === "Limit" ? [makeSource(easeText)] : []) }))[0];
  assert.strictEqual(ease.json.theme, "Convenience");
  assert.strictEqual(ease.json.subtheme, "Ease of Use");

  const repairText = "The refrigerator repair remains unresolved after the technician visit.";
  const repair = run(code, [makeLlm({ theme: "Customer Support", subtheme: "Unresolved Repair", quote: repairText })], (name) => ({ all: () => (name === "Limit" ? [makeSource(repairText)] : []) }))[0];
  assert.strictEqual(repair.json.theme, "Service Experience");
  assert.strictEqual(repair.json.subtheme, "Unresolved Repair");
});

test("Parse Analysis keeps unresolved refrigerator repair primary over support refusal", () => {
  const code = load("parse_analysis.js");
  const text = "I booked a service appointment for my refrigerator and paid the full amount, including the additional charges requested. However, the issue remains unresolved. Although a technician had already revisited once, the problem still wasn’t fixed, and I was told there would be no further visit and that a refund wasn’t possible. When I contacted customer care for help, they refused to assist and ended the call. This is not the kind of service I expected.";
  const out = run(code, [makeLlm({ theme: "Customer Support", subtheme: "Poor Support Handling", quote: text })], (name) => ({ all: () => (name === "Limit" ? [makeSource(text)] : []) }))[0];
  assert.strictEqual(out.json.theme, "Service Experience");
  assert.strictEqual(out.json.subtheme, "Unresolved Repair");
});

test("Parse Analysis maps Professional No-Show to Booking & Availability", () => {
  const code = load("parse_analysis.js");
  const text = "The assigned professional did not show up for the booking.";
  const out = run(code, [makeLlm({ theme: "Professional Quality", subtheme: "Professional No-Show", quote: text })], (name) => ({ all: () => (name === "Limit" ? [makeSource(text)] : []) }))[0];
  assert.strictEqual(out.json.theme, "Booking & Availability");
  assert.strictEqual(out.json.subtheme, "Professional No-Show");
});

test("Parse Analysis marks unverified quotes Incomplete and forces Low confidence", () => {
  const code = load("parse_analysis.js");
  const source = makeSource("The service was late.");
  const llm = makeLlm({ quote: "The service was very late.", confidence: "High", theme: "Service Experience", subtheme: "Late Arrival", sentiment: "Negative" });
  const out = run(code, [llm], (name) => ({ all: () => (name === "Limit" ? [source] : []) }))[0];
  assert.strictEqual(out.json.analysisStatus, "Incomplete");
  assert.strictEqual(out.json.confidence, "Low");
  assert.ok(out.json.humanReviewFlag.includes("Incomplete"));
});

test("Parse Analysis replaces exact placeholders and marks the record Incomplete", () => {
  const code = load("parse_analysis.js");
  const text = "The technician completed the visit.";
  const llm = makeLlm({ quote: text, customerNeed: "REPLACE", expectation: "REPEAT: pending", confidence: "High" });
  const out = run(code, [llm], (name) => ({ all: () => (name === "Limit" ? [makeSource(text)] : []) }))[0];
  assert.strictEqual(out.json.customerNeed, "Not mentioned");
  assert.strictEqual(out.json.expectation, "Not mentioned");
  assert.strictEqual(out.json.analysisStatus, "Incomplete");
  assert.strictEqual(out.json.confidence, "Low");
  assert.ok(![out.json.customerNeed, out.json.expectation, out.json.theme, out.json.subtheme].join(" ").includes("REPLACE"));
  assert.ok(![out.json.customerNeed, out.json.expectation, out.json.theme, out.json.subtheme].join(" ").includes("REPEAT:"));
});

test("Parse Analysis downgrades confidence for any incomplete record", () => {
  const code = load("parse_analysis.js");
  const source = makeSource("The service was late.");
  const llm = makeLlm({ quote: "The service was late.", confidence: "High" });
  const parsed = JSON.parse(llm.json.text);
  delete parsed.segmentContext;
  llm.json.text = JSON.stringify(parsed);
  const out = run(code, [llm], (name) => ({ all: () => (name === "Limit" ? [source] : []) }))[0];
  assert.strictEqual(out.json.analysisStatus, "Incomplete");
  assert.strictEqual(out.json.confidence, "Low");
  assert.ok(out.json.humanReviewFlag.includes("Incomplete"));
});

test("Parse Analysis normalises aliases and grounds invented fields", () => {
  const code = load("parse_analysis.js");
  const source = makeSource("There was an unexpected charge and the price increased.");
  const llm = makeLlm({ theme: "Pricing", subtheme: "unexpected charge", sentiment: "Negative", quote: "There was an unexpected charge", customerNeed: "I need reliable plumbing service", confidence: "High" });
  const out = run(code, [llm], (name) => ({ all: () => (name === "Limit" ? [source] : []) }))[0];
  assert.strictEqual(out.json.theme, "Pricing & Transparency");
  assert.strictEqual(out.json.subtheme, "Unexpected Charges");
  assert.strictEqual(out.json.customerNeed, "Not mentioned");
  assert.strictEqual(out.json.severity, 3);
  assert.strictEqual(out.json.opportunityScore, null);
});

test("Parse Analysis collapses unresolved and support subtheme aliases", () => {
  const code = load("parse_analysis.js");
  const cases = [
    { text: "The repair issue was left unresolved.", subtheme: "unresolved service failure", expected: "Unresolved Service" },
    { text: "The support agent was unhelpful.", subtheme: "poor customer service", expected: "Poor Support Handling" },
    { text: "The refund was not processed.", subtheme: "refund not processed", expected: "Refund Delay" },
  ];
  const sources = cases.map((c) => makeSource(c.text));
  const llms = cases.map((c) => makeLlm({ subtheme: c.subtheme, quote: c.text }));
  const out = run(code, llms, (name) => ({ all: () => (name === "Limit" ? sources : []) }));
  out.forEach((row, index) => {
    assert.strictEqual(row.json.subtheme, cases[index].expected, `subtheme case ${index}`);
  });
});

test("Aggregate Results includes only Valid records and merges subtheme aliases", () => {
  const code = load("aggregate_results.js");
  const base = {
    analysisStatus: "Valid",
    theme: "Pricing & Transparency",
    sentiment: "Negative",
    opportunityScore: 3,
    severity: 3,
    customerNeed: "Not mentioned",
    expectation: "Not mentioned",
    painPoint: "Not mentioned",
    unmetNeed: "Not mentioned",
    alternative: "Not mentioned",
    repeatBookingReason: "Not mentioned",
    nonReturnSignal: "Not mentioned",
    returnBehaviour: "Not mentioned",
  };
  const items = [
    { json: { ...base, subtheme: "Unexpected Charge", quote: "Charge one", reviewText: "Charge one happened." } },
    { json: { ...base, subtheme: "Unexpected Charges", quote: "Charge two", reviewText: "Charge two happened." } },
    { json: { ...base, subtheme: "Unexpected Charges", sentiment: "Neutral", opportunityScore: 2, severity: 1, quote: "Charge three", reviewText: "Charge three happened." } },
    { json: { ...base, subtheme: "Unexpected Charges", sentiment: "Positive", opportunityScore: 1, severity: 0, quote: "Charge four", reviewText: "Charge four happened." } },
    { json: { ...base, subtheme: "Unexpected Charges", quote: "Not a substring", reviewText: "Nothing here." } },
    { json: { ...base, subtheme: "Unexpected Charges", analysisStatus: "Incomplete", quote: "Incomplete quote", reviewText: "Incomplete quote." } },
  ];
  const out = run(code, items);
  assert.strictEqual(out.length, 1, "aliases should merge into one group");
  const group = out[0].json;
  assert.strictEqual(group.Subtheme, "Unexpected Charges");
  assert.strictEqual(group.Mentions, 5, "Incomplete records must be excluded");
  assert.strictEqual(group.NegativeMentions, 3);
  assert.strictEqual(group.PositiveMentions, 1);
  assert.strictEqual(group.NeutralMentions, 1);
  assert.strictEqual(group.SampleQuotes.split(" | ").length, 3, "at most three verified quotes");
  assert.ok(!group.SampleQuotes.includes("Not a substring"));
  assert.strictEqual(group.AverageOpportunityScore, "Not scored");
  assert.strictEqual(group.ThemePriorityScore, "Not scored");
});

test("Evidence Log resolves review IDs and emits all 25 columns", () => {
  const code = load("evidence_log.js");
  const out = run(code, [
    { json: { reviewId: "abc", reviewUrl: "https://play.google.com/x?reviewId=xyz" } },
    { json: { reviewId: "", reviewUrl: "https://play.google.com/x?reviewId=xyz" } },
    { json: { reviewId: "hash_123", reviewUrl: "" } },
  ]);
  assert.strictEqual(out[0].json.ReviewID, "xyz");
  assert.strictEqual(out[1].json.ReviewID, "xyz");
  assert.strictEqual(out[2].json.ReviewID, "hash_123");
  assert.strictEqual(Object.keys(out[0].json).length, 25);
});

test("Bias Analysis counts only valid sentiment and reports incomplete/failed separately", () => {
  const code = load("bias_analysis.js");
  const counts = { "Get row(s) in sheet": 10, "Clean Reviews": 9, "Remove Duplicates": 8, "Filter InstaHelp": 7, Limit: 6 };
  const dollar = (name) => ({ all: () => Array.from({ length: counts[name] ?? 0 }, () => ({ json: {} })) });
  const items = [
    { json: { analysisStatus: "Valid", sentiment: "Negative" } },
    { json: { analysisStatus: "Valid", sentiment: "Negative" } },
    { json: { analysisStatus: "Valid", sentiment: "Positive" } },
    { json: { analysisStatus: "Incomplete", sentiment: "Positive" } },
    { json: { analysisStatus: "Incomplete", sentiment: "Positive" } },
    { json: { analysisStatus: "Parse failed", sentiment: "Positive" } },
  ];
  const out = run(code, items, dollar)[0].json;
  assert.strictEqual(out.TotalAnalyzedReviews, 3);
  assert.strictEqual(out.NegativeReviews, 2);
  assert.strictEqual(out.PositiveReviews, 1);
  assert.strictEqual(out.NeutralReviews, 0);
  assert.ok(out.SentimentDistribution.includes("2 incomplete and 1 parse-failed"));
  assert.ok(out.BiasObservation.includes("truncated 1 filtered record"));
});

let failures = 0;
for (const { name, fn } of tests) {
  try {
    fn();
    console.log("PASS " + name);
  } catch (error) {
    failures++;
    console.error("FAIL " + name);
    console.error("  " + (error && error.message ? error.message : error));
  }
}
if (failures) {
  console.error(`\n${failures} test(s) failed`);
  process.exit(1);
}
console.log(`\nAll ${tests.length} workflow node tests passed`);
