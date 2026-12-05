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


const runParse = (text, overrides) => run(load("parse_analysis.js"), [makeLlm(overrides)], (name) => ({ all: () => (name === "Limit" ? [makeSource(text)] : []) }))[0].json;
const RESURFACES = "again same story no slots visible . in help menu it says currently revisit booking disabled while the product is under warranty for repair. I can't book slots. fridge repair was done just less than a week, problem resurfaces and no human intervention. all stuff in fridge going for a toss, and no response. bots are pathetic I hope someone is llistening";
const NOSHOW = "Twice it has happened - The help assigned didn't turn up and then we follow up with the support to reschedule the booking and wasting time. When we call assigned help, they say- 1. I cannot see the booking on my phone, 2. Next says - I am on leave today. The system needs to be improved. There should be a 2 way confirmation from the help, that she will arrive at scheduled time or not.";

test("Parse Analysis: real 'problem resurfaces' fridge review is Unresolved Repair with severity 4", () => {
  const out = runParse(RESURFACES, { theme: "Booking & Availability", subtheme: "Booking Cancellation", sentiment: "Negative", quote: "fridge repair was done just less than a week, problem resurfaces" });
  assert.strictEqual(out.theme, "Service Experience");
  assert.strictEqual(out.subtheme, "Unresolved Repair");
  assert.strictEqual(out.severity, 4);
});

test("Parse Analysis: real no-show review keeps Booking & Availability, severity 4 and a grounded paraphrase", () => {
  const out = runParse(NOSHOW, { theme: "Professional Quality", subtheme: "Professional No-Show", sentiment: "Negative", quote: "Twice it has happened", expectation: "Assigned help arrives as scheduled", customerNeed: "On-time service delivery" });
  assert.strictEqual(out.theme, "Booking & Availability");
  assert.strictEqual(out.subtheme, "Professional No-Show");
  assert.strictEqual(out.severity, 4);
  assert.strictEqual(out.expectation, "Assigned help arrives as scheduled");
  assert.strictEqual(out.customerNeed, "On-time service delivery");
});

test("Parse Analysis rejects a field supported only by one shared word", () => {
  const out = runParse("The cleaner arrived late and skipped the bathroom.", { theme: "Service Experience", subtheme: "Late Arrival", quote: "The cleaner arrived late", painPoint: "Cleaner demanded extra money and refused the refund", customerNeed: "Not mentioned" });
  assert.strictEqual(out.painPoint, "Not mentioned");
});

test("Parse Analysis rejects a number that is not in the review", () => {
  const out = runParse("They charged me Rs 300 extra.", { theme: "Pricing & Transparency", subtype: "x", subtheme: "Unexpected Charges", quote: "They charged me Rs 300 extra.", painPoint: "Charged Rs 500 extra" });
  assert.strictEqual(out.painPoint, "Not mentioned");
});

test("Parse Analysis derives confidence from evidence, ignoring the model's High label", () => {
  const text = "The cleaner arrived late and skipped the bathroom.";
  const weak = runParse(text, { theme: "Service Experience", subtheme: "Late Arrival", quote: "The cleaner arrived late", confidence: "High" });
  assert.strictEqual(weak.analysisStatus, "Valid");
  assert.strictEqual(weak.confidence, "Medium");
  const strong = runParse(text, { theme: "Service Experience", subtheme: "Late Arrival", quote: "The cleaner arrived late", confidence: "Low", painPoint: "Cleaner arrived late", experience: "The cleaner skipped the bathroom" });
  assert.strictEqual(strong.confidence, "High");
});

test("Parse Analysis marks a record Incomplete when two or more fields are unsupported", () => {
  const out = runParse("The cleaner arrived late.", { theme: "Service Experience", subtheme: "Late Arrival", quote: "The cleaner arrived late", segmentContext: "Young office-goers", unmetNeed: "Refund processed instantly", confidence: "High" });
  assert.strictEqual(out.analysisStatus, "Incomplete");
  assert.strictEqual(out.confidence, "Low");
  assert.ok(out.parseError.includes("Unsupported analytic fields"));
  assert.strictEqual(out.segmentContext, "Not mentioned");
});

test("Parse Analysis labels self-reported repeat as customer-reported, not verified", () => {
  const out = runParse("I booked Urban Company again last month and I will book again.", { theme: "Convenience", subtheme: "Ease of Use", sentiment: "Positive", quote: "I will book again." });
  assert.ok(out.returnBehaviour.startsWith("Customer-reported past:") || out.returnBehaviour.startsWith("Intention:"));
  assert.ok(!/actual/i.test(out.returnBehaviour));
});

test("Parse Analysis: generic dissatisfaction is not a non-return signal and opportunity stays unscored", () => {
  const out = runParse("I am fed up with complaining about this app.", { theme: "App & Technology", subtheme: "App Malfunction", sentiment: "Negative", quote: "I am fed up with complaining about this app." });
  assert.strictEqual(out.nonReturnSignal, "Not mentioned");
  assert.strictEqual(out.repeatBookingImpact, "Unclear");
  assert.strictEqual(out.opportunityScore, null);
});

test("Aggregate Results does not let a record the parser marked Incomplete into valid aggregates", () => {
  const bad = runParse("The cleaner arrived late.", { theme: "Service Experience", subtheme: "Late Arrival", quote: "The cleaner arrived late", segmentContext: "Young office-goers", unmetNeed: "Refund processed instantly" });
  const good = runParse("The cleaner arrived late.", { theme: "Service Experience", subtheme: "Late Arrival", quote: "The cleaner arrived late" });
  const agg = run(load("aggregate_results.js"), [{ json: bad }, { json: good }]);
  assert.strictEqual(agg.length, 1);
  assert.strictEqual(agg[0].json.Mentions, 1);
});

test("Every workflow Code node matches its maintained source file", () => {
  const wf = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "Urban Company Customer Discovery Engine FINAL - PART 1 COMPLETE.json"), "utf8"));
  const files = { "Clean Reviews": "clean_reviews.js", "Parse Analysis": "parse_analysis.js", "Aggregate Results": "aggregate_results.js", "Evidence Log": "evidence_log.js", "Bias Analysis": "bias_analysis.js" };
  assert.strictEqual(wf.nodes.length, 15);
  const removedIds = ["febeff0f-e185-4c6f-a3b6-8b18de7d3d82", "364c169c-38d5-4a62-8b8b-c67e514754e4"];
  for (const id of removedIds) {
    assert.ok(!wf.nodes.some((n) => n.id === id), "disconnected sample node " + id + " must be removed");
  }
  for (const [name, file] of Object.entries(files)) {
    const node = wf.nodes.find((n) => n.name === name);
    assert.ok(node, name + " node present");
    const eol = (text) => text.replace(/\r\n/g, "\n");
    assert.strictEqual(eol(node.parameters.jsCode), eol(load(file)), name + " code is in sync with src/" + file);
  }
});

const PRICE_INCREASE_TEXT = "The cleaning subscriptions were fairly prices which was the highlight of UC when compared to any other cleaning services and I booked a subscription but after the first time, they'll know that the customer would book again hence increased the price by almost 1500 when trying to renew the same plan. This is not I had expected from UC but at the end they show you their true color. PS: For the below response, the market standard rate cannot go from 2100 to 3400 in 2 months, people are not stupid.";
const FRIDGE_TEXT = "I booked a service appointment for my refrigerator and paid the full amount, including the additional charges requested. However, the issue remains unresolved. Although a technician had already revisited once, the problem still wasn't fixed, and I was told there would be no further visit and that a refund wasn't possible. When I contacted customer care for help, they refused to assist and ended the call. This is not the kind of service I expected.";
const NOSHOW_TEXT = "Twice it has happened - The help assigned didn't turn up and then we follow up with the support to reschedule the booking and wasting time. When we call assigned help, they say- 1. I cannot see the booking on my phone, 2. Next says - I am on leave today. The system needs to be improved. There should be a 2 way confirmation from the help, that she will arrive at scheduled time or not.";
const APP_TEXT = "extremely helpful app for people of all ages, for young office goers, it is EXTREMELY helpful to get jobs done around the house quickly during downtime while for older people, the app interface is easy to use and the professionals provided by the app have good communication to make them understand what is required, what needs to be done and what is the ACTUAL scope of work. 10/10, highly recommend";
const CANCELLATION_TEXT = "Very disappointing experience with Urban Company's Bathroom Cleaning Service! They cancel bookings so casually without providing proper information or timely communication. This is extremely inconvenient, especially when you have urgent requirements and make plans based on a confirmed booking. My suggestion: Don't rely on Urban Company if you need a service urgently. They may cancel at the last minute, leaving you with no alternative. Very poor service and unreliable booking experience!";
const SUPPORT_TEXT = "I wish I could give lower ratings than this for my experience, just horrible. The customer support team as well as most of the professionals employed especially in the appliance repair and servicing domain. It would be best for you guys to stop promising those services if you aren't capable of providing.";
const REFUND_TEXT = "Even after having a written chat history about refund being processed, they don't honor and there is no option to call any helpline number. Even if they call, they keep you on hold for 10mins or longer on the pretext of checking the issue, so that you will get frustrated and disconnect the call yourself Pathetic service to say the least";
const CLEANING_TEXT = "[NAME REDACTED] Very bad experiance today with my kitchen cleaning which was booked for total kitchen cleaning with package of Rs 2395/-, today in my home at [ADDRESS REDACTED] three persons come to clean my kitchen and bathroom, leader of the team and one of his companion forced me to give good rating but after full payment I find that many areas of my kitchen remain dirty specially floor, I took this matter to their notice but they just ignore it as if payment done so what you can do? which is just ununbelievable from such professional company although I have paid a handsome amount, not only that I also want to inform the company that the leader and one of his companion frequently told me to take their personal ph no as I can call them personally next time without informing the company, when I told them about the company they told us nothing to worry it is a regular practice, so I want to request the company to identify such type of betrayer of the company as well as very poor unskilled performars who are actually killing the reputation of the company.";
const CHARGES_TEXT = "people are so unprofessional. random pending charges are added. it's just the same they are running. it was professional before. they are running a lot of hidden pending charges. be careful while you place any order. no support person will help, they will just lecture you saying we cannot remove those charges, we don't have any way to do. just pay and move on.";
const LAPTOP_TEXT = "Used it for fixing my HP laptop screen. He took my laptop for a couple days. Not only did he overcharge and use an unoriginal part ( which I now believe to be a possibly unnecessary replacement since it seemed to be a wiring problem) but also, my laptop started dying, one thing at a time. Within 1-2 months, 4 functions had developed problems. Screen, battery, keyboard, touchpad. Horrendous service. Never ever had any issue with my laptop before it.";

test("Regression 10.1: price increase quote accepted and explicit unfair increase is severity 3", () => {
  const out = runParse(PRICE_INCREASE_TEXT, {
    theme: "Pricing & Transparency", subtheme: "Price Increase", sentiment: "Negative",
    quote: "For the below response, the market standard rate cannot go from 2100 to 3400 in 2 months, people are not stupid.",
  });
  assert.strictEqual(out.analysisStatus, "Valid");
  assert.strictEqual(out.theme, "Pricing & Transparency");
  assert.strictEqual(out.subtheme, "Price Increase");
  assert.strictEqual(out.severity, 3);
});

test("Regression 10.2: refrigerator repair keeps grounded need, trigger and unmet need", () => {
  const out = runParse(FRIDGE_TEXT, {
    theme: "Customer Support", subtheme: "Poor Support Handling", sentiment: "Negative",
    quote: "However, the issue remains unresolved.",
    customerNeed: "A working refrigerator repair",
    expectation: "The refrigerator issue would be fixed",
    trigger: "A service appointment for the refrigerator repair",
    unmetNeed: "A refund because the refrigerator was not fixed",
  });
  assert.strictEqual(out.analysisStatus, "Valid");
  assert.strictEqual(out.theme, "Service Experience");
  assert.strictEqual(out.subtheme, "Unresolved Repair");
  assert.strictEqual(out.severity, 4);
  assert.strictEqual(out.customerNeed, "A working refrigerator repair");
  assert.strictEqual(out.trigger, "A service appointment for the refrigerator repair");
  assert.strictEqual(out.unmetNeed, "A refund because the refrigerator was not fixed");
});

test("Regression 10.3: professional no-show keeps grounded expectation, need, trigger and unmet need", () => {
  const out = runParse(NOSHOW_TEXT, {
    theme: "Professional Quality", subtheme: "Professional No-Show", sentiment: "Negative",
    quote: "The help assigned didn't turn up",
    customerNeed: "On-time service delivery",
    expectation: "Assigned help arrives as scheduled",
    trigger: "A rescheduled booking after the no-show",
    unmetNeed: "Confirmation before the help arrives",
  });
  assert.strictEqual(out.analysisStatus, "Valid");
  assert.strictEqual(out.theme, "Booking & Availability");
  assert.strictEqual(out.subtheme, "Professional No-Show");
  assert.strictEqual(out.severity, 4);
  assert.strictEqual(out.expectation, "Assigned help arrives as scheduled");
  assert.strictEqual(out.customerNeed, "On-time service delivery");
  assert.strictEqual(out.trigger, "A rescheduled booking after the no-show");
  assert.strictEqual(out.unmetNeed, "Confirmation before the help arrives");
});

test("Regression 10.4: positive app paraphrase is rejected but taxonomy still normalises", () => {
  const out = runParse(APP_TEXT, {
    theme: "Customer Support", subtheme: "Ease of Use", sentiment: "Positive",
    quote: "The app interface is easy to use and the professionals provided by the app have good communication skills.",
  });
  assert.strictEqual(out.analysisStatus, "Incomplete");
  assert.strictEqual(out.confidence, "Low");
  assert.strictEqual(out.theme, "Convenience");
  assert.strictEqual(out.subtheme, "Ease of Use");
  assert.ok(out.parseError.includes("Quote not verified"));
});

test("Regression 10.5: booking cancellation keeps exact quote, taxonomy and stated reliance risk", () => {
  const out = runParse(CANCELLATION_TEXT, {
    theme: "Booking & Availability", subtheme: "Booking Cancellation", sentiment: "Negative",
    quote: "They cancel bookings so casually without providing proper information or timely communication.",
    customerNeed: "Timely information about a cancelled booking",
    expectation: "Timely communication when bookings are cancelled",
    unmetNeed: "Reliable booking communication",
  });
  assert.strictEqual(out.analysisStatus, "Valid");
  assert.strictEqual(out.theme, "Booking & Availability");
  assert.strictEqual(out.subtheme, "Booking Cancellation");
  assert.strictEqual(out.severity, 3);
  assert.strictEqual(out.repeatBookingImpact, "Negative");
  assert.ok(out.nonReturnSignal.includes("Don't rely on Urban Company"));
  assert.strictEqual(out.returnBehaviour, "Not mentioned");
});

test("Regression 10.6: poor customer support stays Customer Support with grounded fields", () => {
  const out = runParse(SUPPORT_TEXT, {
    theme: "Customer Support", subtheme: "Poor Support Handling", sentiment: "Negative",
    quote: "The customer support team as well as most of the professionals employed especially in the appliance repair and servicing domain.",
    customerNeed: "Appliance repair support",
    painPoint: "Support for appliance repair was horrible",
  });
  assert.strictEqual(out.analysisStatus, "Valid");
  assert.strictEqual(out.theme, "Customer Support");
  assert.strictEqual(out.subtheme, "Poor Support Handling");
  assert.strictEqual(out.customerNeed, "Appliance repair support");
  assert.strictEqual(out.painPoint, "Support for appliance repair was horrible");
});

test("Regression 10.7: refund delay alias is normalised and supported fields survive", () => {
  const out = runParse(REFUND_TEXT, {
    theme: "Customer Support", subtheme: "refund not processed", sentiment: "Negative",
    quote: "Even after having a written chat history about refund being processed, they don't honor",
    painPoint: "The refund was not honored and there was no helpline",
  });
  assert.strictEqual(out.analysisStatus, "Valid");
  assert.strictEqual(out.theme, "Customer Support");
  assert.strictEqual(out.subtheme, "Refund Delay");
  assert.strictEqual(out.painPoint, "The refund was not honored and there was no helpline");
});

test("Regression 10.8: poor cleaning quality is Service Experience with exact quote", () => {
  const out = runParse(CLEANING_TEXT, {
    theme: "Service Experience", subtheme: "Poor work quality", sentiment: "Negative",
    quote: "many areas of my kitchen remain dirty specially floor",
    painPoint: "Dirty kitchen and unskilled cleaners",
    unmetNeed: "Skilled cleaning staff",
  });
  assert.strictEqual(out.analysisStatus, "Valid");
  assert.strictEqual(out.theme, "Service Experience");
  assert.strictEqual(out.subtheme, "Poor Work Quality");
  assert.strictEqual(out.severity, 3);
  assert.strictEqual(out.painPoint, "Dirty kitchen and unskilled cleaners");
});

test("Regression 10.9: pending and hidden charges are severity 3, not zero", () => {
  const out = runParse(CHARGES_TEXT, {
    theme: "Pricing & Transparency", subtheme: "Unexpected Charges", sentiment: "Negative",
    quote: "random pending charges are added",
    painPoint: "Random hidden charges were added",
    customerNeed: "Transparent pricing without hidden charges",
  });
  assert.strictEqual(out.analysisStatus, "Valid");
  assert.strictEqual(out.theme, "Pricing & Transparency");
  assert.strictEqual(out.subtheme, "Unexpected Charges");
  assert.strictEqual(out.severity, 3);
  assert.strictEqual(out.painPoint, "Random hidden charges were added");
});

test("Regression 10.10: laptop overcharge and unoriginal part remain Service Experience / Poor Work Quality", () => {
  const out = runParse(LAPTOP_TEXT, {
    theme: "Service Experience", subtheme: "Poor Work Quality", sentiment: "Negative",
    quote: "use an unoriginal part",
    customerNeed: "Fix the laptop and stop the overcharge",
    expectation: "A fair repair charge for the laptop",
    painPoint: "He overcharged and the repair was horrendous",
  });
  assert.strictEqual(out.analysisStatus, "Valid");
  assert.strictEqual(out.theme, "Service Experience");
  assert.strictEqual(out.subtheme, "Poor Work Quality");
  assert.strictEqual(out.severity, 3);
  assert.strictEqual(out.painPoint, "He overcharged and the repair was horrendous");
});

const QUOTE_TEXT = "The professional arrived late.";
const quoteCase = (quote) => runParse(QUOTE_TEXT, { theme: "Service Experience", subtheme: "Late Arrival", sentiment: "Negative", quote });
test("Strict quote Q1: exact quote is valid", () => {
  assert.strictEqual(quoteCase(QUOTE_TEXT).analysisStatus, "Valid");
});
test("Strict quote Q2: case-changed quote is incomplete", () => {
  assert.strictEqual(quoteCase("the professional arrived late.").analysisStatus, "Incomplete");
});
test("Strict quote Q3: changed whitespace is incomplete", () => {
  assert.strictEqual(quoteCase("The professional arrived  late.").analysisStatus, "Incomplete");
});
test("Strict quote Q4: exact contiguous substring is valid", () => {
  assert.strictEqual(quoteCase("The professional arrived").analysisStatus, "Valid");
});
test("Strict quote Q5: substituted word is incomplete", () => {
  assert.strictEqual(quoteCase("The professional arrived early.").analysisStatus, "Incomplete");
});
test("Strict quote Q6: empty quote is incomplete", () => {
  assert.strictEqual(quoteCase("").analysisStatus, "Incomplete");
});

const themeCase = (theme) => runParse(QUOTE_TEXT, { theme, subtheme: "General", sentiment: "Negative", quote: QUOTE_TEXT });
test("Theme allowlist T1: canonical theme is valid", () => {
  assert.strictEqual(themeCase("Trust & Safety").analysisStatus, "Valid");
});
test("Theme allowlist T2: lowercase alias normalises and stays valid", () => {
  const out = themeCase("trust & safety");
  assert.strictEqual(out.analysisStatus, "Valid");
  assert.strictEqual(out.theme, "Trust & Safety");
});
test("Theme allowlist T3: uppercase alias normalises and stays valid", () => {
  const out = themeCase("BOOKING & AVAILABILITY");
  assert.strictEqual(out.analysisStatus, "Valid");
  assert.strictEqual(out.theme, "Booking & Availability");
});
test("Theme allowlist T4: unknown theme is incomplete and preserved", () => {
  const out = themeCase("Random Category");
  assert.strictEqual(out.analysisStatus, "Incomplete");
  assert.strictEqual(out.theme, "Random Category");
});
test("Theme allowlist T5: empty theme is incomplete", () => {
  const out = themeCase("");
  assert.strictEqual(out.analysisStatus, "Incomplete");
  assert.strictEqual(out.theme, "Not mentioned");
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
