const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const SRC = path.join(__dirname, "..", "src");
const load = (name) => fs.readFileSync(path.join(SRC, name), "utf8");
const rawRun = (code, items, dollar) => new Function("items", "$", code)(items, dollar || (() => ({ all: () => [] })));
// Ordinary parser tests model n8n's normal pairedItem metadata. Tests for missing/invalid links use rawRun.
const run = (code, items, dollar) => rawRun(code, items.map((item, index) => ({ ...item, pairedItem: item.pairedItem ?? { item: index } })), dollar);

const makeLlm = (overrides) => ({
  json: {
    text: JSON.stringify({
      reviewId: "r1",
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
    { text: "The technician was rude and the issue was unresolved. I will never book again.", llm: { theme: "Service Experience", subtheme: "Unresolved Repair", sentiment: "Negative", severity: 5, opportunityScore: 5, quote: "the issue was unresolved", confidence: "High" }, impact: "Negative", severity: 3, opportunity: null },
    { text: "I will book again for the cleaning. However, I will never use them for repairs again.", llm: { theme: "Service Experience", subtheme: "Mixed Experience", sentiment: "Mixed", severity: 4, opportunityScore: 4, quote: "I will book again for the cleaning. However, I will never use them for repairs again.", confidence: "High" }, impact: "Mixed", severity: 0, opportunity: null },
    { text: "The cleaning was okay.", llm: { theme: "Service Experience", subtheme: "Average Service", sentiment: "Neutral", severity: 3, opportunityScore: 3, quote: "The cleaning was okay.", confidence: "High", repeatBookingImpact: "Negative" }, impact: "Unclear", severity: 0, opportunity: null },
    { text: "I am fed up with complaining about Urban Company.", llm: { theme: "Other", subtheme: "General Experience", sentiment: "Negative", quote: "I am fed up with complaining about Urban Company." }, impact: "Unclear", severity: 0, opportunity: null },
    { text: "6 km away I cannot come.", llm: { theme: "Other", subtheme: "General Experience", sentiment: "Neutral", quote: "6 km away I cannot come." }, impact: "Unclear", severity: 0, opportunity: null },
    { text: "The wax burn caused an injury and I had to visit the doctor.", llm: { theme: "Trust & Safety", subtheme: "Injury", sentiment: "Negative", severity: 0, opportunityScore: 1, quote: "The wax burn caused an injury", confidence: "High" }, impact: "Unclear", severity: 4, opportunity: null },
    { text: "This is the third time the same problem happened.", llm: { theme: "Service Experience", subtheme: "Repeated Failure", sentiment: "Negative", severity: 0, opportunityScore: 1, quote: "This is the third time the same problem happened.", confidence: "High" }, impact: "Unclear", severity: 4, opportunity: null },
    { text: "They increased the price by almost 1500 when renewing the same plan.", llm: { theme: "Pricing & Transparency", subtheme: "Price Increase", sentiment: "Negative", severity: 0, opportunityScore: 1, quote: "increased the price by almost 1500", confidence: "High" }, impact: "Unclear", severity: 3, opportunity: null },
    { text: "They increased the price after the first booking from 100 to 200.", llm: { theme: "Pricing & Transparency", subtheme: "Price Increase", sentiment: "Negative", severity: 0, opportunityScore: 1, quote: "increased the price after the first booking from 100 to 200", confidence: "High" }, impact: "Unclear", severity: 3, opportunity: null },
    { text: "They charged cancellation fees. This is robbery.", llm: { theme: "Pricing & Transparency", subtheme: "Unexpected Charges", sentiment: "Negative", severity: 5, opportunityScore: 5, quote: "They charged cancellation fees.", confidence: "High" }, impact: "Unclear", severity: 3, opportunity: null },
    { text: "The app is bleeding money and the charges are hidden.", llm: { theme: "Pricing & Transparency", subtheme: "Unexpected Charges", sentiment: "Negative", severity: 5, opportunityScore: 5, quote: "the charges are hidden", confidence: "High" }, impact: "Unclear", severity: 3, opportunity: null },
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

test("Advice to other customers does not become the reviewer's personal non-return signal", () => {
  const text = "Very disappointing experience with Urban Company's Bathroom Cleaning Service! They cancel bookings so casually without providing proper information or timely communication. This is extremely inconvenient, especially when you have urgent requirements and make plans based on a confirmed booking. My suggestion: Don't rely on Urban Company if you need a service urgently. They may cancel at the last minute, leaving you with no alternative. Very poor service and unreliable booking experience!";
  const out = runParse(text, {
    theme: "Booking & Availability",
    subtheme: "Booking Cancellation",
    sentiment: "Negative",
    repeatBookingImpact: "Unclear",
    nonReturnSignal: "Not mentioned",
    quote: "They cancel bookings so casually without providing proper information or timely communication."
  });
  assert.strictEqual(out.repeatBookingImpact, "Unclear");
  assert.strictEqual(out.nonReturnSignal, "Not mentioned");
  assert.strictEqual(out.returnBehaviour, "Not mentioned");
});

test("Explicit first-person non-return evidence remains a negative retention signal", () => {
  const text = "I will never use Urban Company again because the repair was not fixed.";
  const out = runParse(text, { theme: "Service Experience", subtheme: "Unresolved Repair", sentiment: "Negative", quote: text });
  assert.strictEqual(out.repeatBookingImpact, "Negative");
  assert.ok(out.nonReturnSignal.includes("I will never use Urban Company again"));
});

test("Subscription renewal trigger is accepted only when plan and renewal evidence are present", () => {
  const supported = "The cleaning subscriptions were fairly priced initially. I booked a subscription, but they increased the price by almost 1500 when trying to renew the same plan.";
  const supportedOut = runParse(supported, {
    theme: "Pricing & Transparency", subtheme: "Price Increase", sentiment: "Negative",
    trigger: "Subscription renewal", quote: supported
  });
  assert.strictEqual(supportedOut.trigger, "Subscription renewal");
  assert.strictEqual(supportedOut.analysisStatus, "Valid");

  const unsupported = "The bathroom cleaning booking was cancelled without notice, and the service was inconvenient.";
  const unsupportedOut = runParse(unsupported, {
    theme: "Booking & Availability", subtheme: "Booking Cancellation", sentiment: "Negative",
    trigger: "Subscription renewal", quote: unsupported
  });
  assert.strictEqual(unsupportedOut.trigger, "Not mentioned");
});

test("Unresolved refrigerator repair accepts the exact quote but rejects a paraphrase", () => {
  const review = "I booked a service appointment for my refrigerator and paid the full amount, including the additional charges requested. However, the issue remains unresolved. Although a technician had already revisited once, the problem still wasn’t fixed, and I was told there would be no further visit and that a refund wasn’t possible. When I contacted customer care for help, they refused to assist and ended the call. This is not the kind of service I expected.";
  const exactQuote = "Although a technician had already revisited once, the problem still wasn’t fixed, and I was told there would be no further visit and that a refund wasn’t possible.";
  const exact = runParse(review, { theme: "Service Experience", subtheme: "Unresolved Repair", sentiment: "Negative", quote: exactQuote });
  assert.strictEqual(exact.theme, "Service Experience");
  assert.strictEqual(exact.subtheme, "Unresolved Repair");
  assert.strictEqual(exact.quote, exactQuote);
  assert.strictEqual(exact.analysisStatus, "Valid");

  const paraphrase = "The technician came back, but the refrigerator problem was still not resolved and no refund was offered.";
  const rejected = runParse(review, { theme: "Service Experience", subtheme: "Unresolved Repair", sentiment: "Negative", quote: paraphrase });
  assert.strictEqual(rejected.theme, "Service Experience");
  assert.strictEqual(rejected.subtheme, "Unresolved Repair");
  assert.strictEqual(rejected.quote, "Not mentioned");
  assert.strictEqual(rejected.analysisStatus, "Incomplete");
  assert.ok(rejected.parseError.includes("Quote not verified as one exact continuous source substring"));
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


test("Parse Analysis maps poor work quality and incomplete work to Service Experience", () => {
  const code = load("parse_analysis.js");
  const text = "The bathroom cleaning was poor and the work was incomplete.";
  const out = run(code, [makeLlm({
    theme: "Professional Quality",
    subtheme: "Poor Work Quality",
    sentiment: "Negative",
    quote: text
  })], (name) => ({ all: () => (name === "Limit" ? [makeSource(text)] : []) }))[0];
  assert.strictEqual(out.json.theme, "Service Experience");
  assert.strictEqual(out.json.subtheme, "Poor Work Quality");
});

test("Parse Analysis maps Professional No-Show to Booking & Availability", () => {
  const code = load("parse_analysis.js");
  const text = "The assigned professional did not show up for the booking.";
  const out = run(code, [makeLlm({ theme: "Professional Quality", subtheme: "Professional No-Show", quote: text })], (name) => ({ all: () => (name === "Limit" ? [makeSource(text)] : []) }))[0];
  assert.strictEqual(out.json.theme, "Booking & Availability");
  assert.strictEqual(out.json.subtheme, "Professional No-Show");
});


test("Parse Analysis rejects an unsupported AI theme/subtheme classification", () => {
  const code = load("parse_analysis.js");
  const text = "The cleaning was excellent and the professional was helpful.";
  const out = run(code, [makeLlm({
    theme: "Pricing & Transparency",
    subtheme: "Price Increase",
    sentiment: "Positive",
    quote: text
  })], (name) => ({ all: () => (name === "Limit" ? [makeSource(text)] : []) }))[0];
  assert.strictEqual(out.json.analysisStatus, "Incomplete");
  assert.ok(out.json.parseError.includes("Subtheme is not supported"));
  assert.strictEqual(out.json.confidence, "Low");
});

test("LLM prompt explicitly handles negation, historical wording and mixed sentiment", () => {
  const prompt = load("prompt.txt");
  for (const required of [
    "Judge the whole current experience",
    "Apply negation in context",
    "I don't recommend this service",
    '"not good" is negative',
    '"not bad" is not automatically negative',
    "It used to be good, but now it is unreliable",
    "The booking was easy, but the service quality was poor",
    "The professional was polite, but the repair was unsuccessful",
    "never from the rating",
    "SUBTHEME DISAMBIGUATION",
    "Professional No-Show: the assigned person did not attend",
    "Late Arrival: the person eventually arrived",
    "General waiting:",
    "Unresolved Repair: a repair was attempted",
    "Service Unavailability: the requested service, professional, location or time slot is unavailable",
    "Booking Confirmation Failure: payment or booking submission occurred but the booking was not confirmed",
    "Booking Flow / Location Issue:",
    "A long wait before a slot is assigned",
    "Professional Quality: use for the professional's conduct",
    "App Malfunction: a concrete technical failure occurred",
    "Multiple issues: identify the main event",
    "Use JSON null only for opportunityScore"
  ]) {
    assert.ok(prompt.includes(required), `Prompt is missing sentiment guidance: ${required}`);
  }
  const workflowPath = path.join(__dirname, "..", "Urban Company Customer Discovery Engine FINAL - PART 1 COMPLETE.json");
  const workflow = JSON.parse(fs.readFileSync(workflowPath, "utf8"));
  const chain = workflow.nodes.find((node) => node.name === "Basic LLM Chain");
  assert.strictEqual(chain.parameters.text, "=" + prompt, "Embedded n8n prompt must match maintained prompt.txt");
});

test("LLM prompt gives whole-review classification, evidence relevance and retention safeguards", () => {
  const prompt = load("prompt.txt");
  for (const phrase of [
    "Identify the actual event or experience",
    "main reason the review was written",
    "First locate the exact words in the supplied Review Text, then copy that passage",
    "compare the quote against the supplied Review Text word-for-word",
    "Never reuse, carry forward or infer a field, trigger, event, quote, customer fact or classification from another review",
    "For the existing trigger label \"Subscription renewal\", require BOTH",
    "Positive sentiment does not prove repeat intent",
    "Capture an explicit improvement suggestion even when the review is otherwise positive",
    "The current deterministic pipeline also assigns severity 3 when the review explicitly states that a price was increased",
    "Convenience; Other",
    "I don't recommend this service",
    "The app would not load",
    "I had to wait for the technician"
  ]) assert.ok(prompt.includes(phrase), `Missing prompt guidance: ${phrase}`);
});

test("Parse Analysis flags a clearly negative-only review labelled Positive for human review without overwriting the label", () => {
  const text = "The assigned professional did not show up for the booking.";
  const out = runParse(text, { theme: "Booking & Availability", subtheme: "Professional No-Show", sentiment: "Positive", quote: text });
  assert.strictEqual(out.analysisStatus, "Incomplete");
  assert.ok(out.parseError.includes("Sentiment contradiction"));
  assert.strictEqual(out.sentiment, "Positive", "the model's label must not be silently overwritten");
  assert.ok(out.humanReviewFlag.startsWith("Review - Incomplete"));
});

test("Parse Analysis does not flatten clearly mixed review language into Positive", () => {
  const code = load("parse_analysis.js");
  const text = "The app is easy to use, but the technician did not show up.";
  const out = run(code, [makeLlm({
    theme: "Booking & Availability",
    subtheme: "Professional No-Show",
    sentiment: "Mixed",
    quote: text
  })], (name) => ({ all: () => (name === "Limit" ? [makeSource(text)] : []) }))[0];
  assert.strictEqual(out.json.sentiment, "Mixed");
  assert.ok(!out.json.parseError.includes("sentiment conflicts"));
});

test("Parse Analysis discards an unverified quote instead of passing a paraphrase to Evidence_Log", () => {
  const code = load("parse_analysis.js");
  const source = makeSource("The service was late.");
  const llm = makeLlm({ quote: "The service arrived much later than promised.", confidence: "High", theme: "Booking & Availability", subtheme: "Late Arrival", sentiment: "Negative" });
  const out = run(code, [llm], (name) => ({ all: () => (name === "Limit" ? [source] : []) }))[0];
  assert.strictEqual(out.json.analysisStatus, "Incomplete");
  assert.strictEqual(out.json.confidence, "Low");
  assert.strictEqual(out.json.quote, "Not mentioned", "unverified paraphrase must not reach the evidence output field");
  assert.ok(out.json.parseError.includes("exact continuous source substring"));
  assert.ok(out.json.rawLLMResponse.includes("The service arrived much later than promised."), "retain raw model response for audit only");
  const evidence = run(load("evidence_log.js"), [{ json: out.json }])[0].json;
  assert.strictEqual(evidence.EvidenceQuote, "Not mentioned");
});

test("Parse Analysis rejects an exact but semantically unrelated quote for a recognised subtheme", () => {
  const text = "The technician arrived two hours late. The app is easy to use.";
  const out = runParse(text, {
    theme: "Booking & Availability",
    subtheme: "Late Arrival",
    sentiment: "Negative",
    quote: "The app is easy to use."
  });
  assert.strictEqual(out.quote, "Not mentioned");
  assert.strictEqual(out.analysisStatus, "Incomplete");
  assert.strictEqual(out.confidence, "Low");
  assert.ok(out.humanReviewFlag.includes("Incomplete"));
  assert.ok(out.parseError.includes("does not itself support the assigned subtheme"));
});

test("Parse Analysis accepts an exact quote that itself supports the recognised subtheme", () => {
  const text = "The technician arrived two hours late. The app is easy to use.";
  const out = runParse(text, {
    theme: "Booking & Availability",
    subtheme: "Late Arrival",
    sentiment: "Negative",
    quote: "arrived two hours late"
  });
  assert.strictEqual(out.quote, "arrived two hours late");
  assert.strictEqual(out.analysisStatus, "Valid");
});

test("Parse Analysis rejects missing, empty, altered-grammar and assembled quotes", () => {
  const text = "The technician arrived late, but the repair was unsuccessful.";
  const cases = [
    { quote: "" },
    { quote: "The technician arrived much later." },
    { quote: "The technician arrived late the repair was unsuccessful." },
    { omit: true }
  ];
  for (const testCase of cases) {
    const llm = makeLlm({ theme: "Booking & Availability", subtheme: "Late Arrival", sentiment: "Negative", quote: testCase.quote ?? "The technician arrived late" });
    if (testCase.omit) {
      const parsed = JSON.parse(llm.json.text);
      delete parsed.quote;
      llm.json.text = JSON.stringify(parsed);
    }
    const out = run(load("parse_analysis.js"), [llm], (name) => ({ all: () => (name === "Limit" ? [makeSource(text)] : []) }))[0].json;
    assert.strictEqual(out.quote, "Not mentioned");
    assert.strictEqual(out.analysisStatus, "Incomplete");
    assert.strictEqual(out.confidence, "Low");
    assert.ok(out.humanReviewFlag.includes("Incomplete"));
  }
});

test("Raw model response stays in parser audit output and never reaches sheet or aggregate outputs", () => {
  const bad = runParse("The technician arrived late.", {
    theme: "Booking & Availability", subtheme: "Late Arrival", sentiment: "Negative",
    quote: "The technician arrived much later than promised."
  });
  assert.ok(bad.rawLLMResponse.includes("The technician arrived much later than promised."));
  const evidence = run(load("evidence_log.js"), [{ json: bad }])[0].json;
  assert.strictEqual(evidence.EvidenceQuote, "Not mentioned");
  assert.ok(!Object.keys(evidence).some((key) => /rawLLMResponse|raw/i.test(key)));
  const aggregate = run(load("aggregate_results.js"), [{ json: bad }]);
  assert.strictEqual(aggregate.length, 0);
  assert.ok(aggregate.every((row) => !Object.keys(row.json).some((key) => /rawLLMResponse|raw/i.test(key))));
});

test("Parse Analysis retains exact quote for a free-form subtheme but forces human review", () => {
  const text = "The service used to be good, but the quality has deteriorated.";
  const out = runParse(text, { theme: "Service Experience", subtheme: "Other", sentiment: "Negative", quote: text });
  assert.strictEqual(out.quote, text);
  assert.strictEqual(out.analysisStatus, "Incomplete");
  assert.strictEqual(out.confidence, "Low");
  assert.ok(out.humanReviewFlag.includes("Incomplete"));
  assert.ok(out.parseError.includes("cannot be machine-verified"));
  const aggregate = run(load("aggregate_results.js"), [{ json: out }]);
  assert.strictEqual(aggregate.length, 0);
});

test("Parse Analysis marks an explicit Not mentioned quote as Incomplete", () => {
  const out = runParse("The technician arrived late.", {
    theme: "Booking & Availability", subtheme: "Late Arrival", sentiment: "Negative", quote: "Not mentioned"
  });
  assert.strictEqual(out.quote, "Not mentioned");
  assert.strictEqual(out.analysisStatus, "Incomplete");
  assert.strictEqual(out.confidence, "Low");
  assert.ok(out.humanReviewFlag.includes("Incomplete"));
});

test("Parse Analysis preserves an exact continuous source quote character-for-character", () => {
  const code = load("parse_analysis.js");
  const text = "The app wouldn't load, even after I tried again.";
  const llm = makeLlm({ theme: "App & Technology", subtheme: "App Malfunction", sentiment: "Negative", quote: "The app wouldn't load, even after I tried again." });
  const out = run(code, [llm], (name) => ({ all: () => (name === "Limit" ? [makeSource(text)] : []) }))[0];
  assert.strictEqual(out.json.quote, "The app wouldn't load, even after I tried again.");
  assert.strictEqual(out.json.analysisStatus, "Valid");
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

test("Parse Analysis blanks two or more unsupported optional fields without invalidating the core analysis", () => {
  const out = runParse("The cleaner arrived late.", { theme: "Service Experience", subtheme: "Late Arrival", quote: "The cleaner arrived late", segmentContext: "Young office-goers", unmetNeed: "Refund processed instantly", confidence: "High" });
  assert.strictEqual(out.analysisStatus, "Valid");
  assert.strictEqual(out.segmentContext, "Not mentioned");
  assert.strictEqual(out.unmetNeed, "Not mentioned");
  assert.strictEqual(out.confidence, "Medium", "unsupported optional fields lower confidence from High");
  assert.ok(out.auditWarnings.includes("segmentContext") && out.auditWarnings.includes("unmetNeed"));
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
  const bad = runParse("The cleaner arrived late.", { theme: "Service Experience", subtheme: "Late Arrival", quote: "The cleaner arrived much later than promised." });
  assert.strictEqual(bad.analysisStatus, "Incomplete");
  const good = runParse("The cleaner arrived late.", { theme: "Service Experience", subtheme: "Late Arrival", quote: "The cleaner arrived late" });
  const agg = run(load("aggregate_results.js"), [{ json: bad }, { json: good }]);
  assert.strictEqual(agg.length, 1);
  assert.strictEqual(agg[0].json.Mentions, 1);
});

test("Every workflow Code node matches its maintained source file", () => {
  const wf = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "Urban Company Customer Discovery Engine FINAL - PART 1 COMPLETE.json"), "utf8"));
  const files = { "Clean Reviews": "clean_reviews.js", "Parse Analysis": "parse_analysis.js", "Aggregate Results": "aggregate_results.js", "Evidence Log": "evidence_log.js", "Bias Analysis": "bias_analysis.js" };
  assert.strictEqual(wf.nodes.length, 15);
  for (const [name, file] of Object.entries(files)) {
    const node = wf.nodes.find((n) => n.name === name);
    assert.ok(node, name + " node present");
    const eol = (text) => text.replace(/\r\n/g, "\n");
    assert.strictEqual(eol(node.parameters.jsCode), eol(load(file)), name + " code is in sync with src/" + file);
  }
});


test("Negative sentiment is not rejected by positive keywords inside negated phrases", () => {
  const cases = [
    { text: "The repair was not fixed. I don't recommend this service.", subtheme: "Unresolved Repair" },
    { text: "The cleaning was not good. The bathroom was left dirty.", subtheme: "Poor Work Quality" },
    { text: "The service was not great. The work was incomplete.", subtheme: "Incomplete Work" },
    { text: "Would never recommend this company because the repair remains unresolved.", subtheme: "Unresolved Repair" },
    { text: "The service used to be good, but now the repair is unresolved.", subtheme: "Unresolved Repair" }
  ];
  for (const sample of cases) {
    const out = runParse(sample.text, {
      theme: "Service Experience",
      subtheme: sample.subtheme,
      sentiment: "Negative",
      quote: sample.text,
      painPoint: sample.text,
      confidence: "High"
    });
    assert.ok(!out.parseError.includes("sentiment conflicts"), sample.text);
  }
});

test("Mixed sentiment is not rejected by a keyword-only rule", () => {
  const text = "The booking was easy, but the professional did not arrive.";
  const out = runParse(text, {
    theme: "Booking & Availability",
    subtheme: "Professional No-Show",
    sentiment: "Mixed",
    quote: text,
    confidence: "High"
  });
  assert.notStrictEqual(out.analysisStatus, "Incomplete");
});

test("Sentiment parser preserves model interpretation for negation, understatement, contrast, sarcasm and neutral facts", () => {
  const cases = [
    { text: "I don't recommend this service.", sentiment: "Negative", theme: "Other", subtheme: "General Experience" },
    { text: "Not very happy with the experience.", sentiment: "Negative", theme: "Other", subtheme: "General Experience" },
    { text: "The booking was easy, but the professional did terrible work.", sentiment: "Mixed", theme: "Service Experience", subtheme: "Poor Work Quality" },
    { text: "The service used to be good, but the quality has deteriorated.", sentiment: "Negative", theme: "Service Experience", subtheme: "Unreliable Service" },
    { text: "The technician visited at 3 PM and left at 4 PM.", sentiment: "Neutral", theme: "Other", subtheme: "General Experience" },
    { text: "Wonderful, another cancellation.", sentiment: "Negative", theme: "Booking & Availability", subtheme: "Booking Cancellation" }
  ];
  for (const sample of cases) {
    const out = runParse(sample.text, {
      theme: sample.theme,
      subtheme: sample.subtheme,
      sentiment: sample.sentiment,
      quote: sample.text
    });
    assert.strictEqual(out.sentiment, sample.sentiment, sample.text);
    assert.strictEqual(out.analysisStatus, "Valid", sample.text);
  }
});

test("Subtheme evidence checks reject generic or positive mentions as negative issue labels", () => {
  const cases = [
    { text: "The price was reasonable and payment was easy.", subtheme: "Price Increase", theme: "Pricing & Transparency" },
    { text: "I paid the amount shown in the original quote.", subtheme: "Unexpected Charges", theme: "Pricing & Transparency" },
    { text: "I have an active subscription for home services.", subtheme: "Subscription Renewal", theme: "Pricing & Transparency" },
    { text: "The refrigerator was repaired successfully and is working now.", subtheme: "Unresolved Repair", theme: "Service Experience" },
    { text: "The cleaning was excellent and the bathroom looks great.", subtheme: "Poor Work Quality", theme: "Service Experience" },
    { text: "I don't recommend this service.", subtheme: "Excellent Service", theme: "Service Experience" },
    { text: "The technician was not late; they arrived on time.", subtheme: "Late Arrival", theme: "Booking & Availability" },
    { text: "There were no unexpected charges.", subtheme: "Unexpected Charges", theme: "Pricing & Transparency" },
    { text: "The app did not crash or freeze.", subtheme: "App Malfunction", theme: "App & Technology" }
  ];
  for (const sample of cases) {
    const out = runParse(sample.text, {
      theme: sample.theme,
      subtheme: sample.subtheme,
      sentiment: "Negative",
      quote: sample.text,
      painPoint: sample.text,
      confidence: "High"
    });
    assert.strictEqual(out.analysisStatus, "Incomplete", `${sample.subtheme} should not pass without matching evidence: ${sample.text}`);
    assert.ok(out.parseError.includes("Subtheme"), sample.text);
  }
});

test("Subtheme evidence checks accept explicit price increases, extra charges and unresolved repairs", () => {
  const cases = [
    { text: "The subscription price increased by 30 percent without notice.", subtheme: "Price Increase", theme: "Pricing & Transparency" },
    { text: "I was charged an unexpected extra fee beyond the quoted amount.", subtheme: "Unexpected Charges", theme: "Pricing & Transparency" },
    { text: "The subscription auto-renewed and I was charged again.", subtheme: "Subscription Renewal", theme: "Pricing & Transparency" },
    { text: "The electrician's repair did not fix the switches and two switches stopped working.", subtheme: "Unresolved Repair", theme: "Service Experience" },
    { text: "The bathroom cleaning was poor and several areas were left dirty.", subtheme: "Poor Work Quality", theme: "Service Experience" }
  ];
  for (const sample of cases) {
    const out = runParse(sample.text, {
      theme: sample.theme,
      subtheme: sample.subtheme,
      sentiment: "Negative",
      quote: sample.text,
      painPoint: sample.text,
      confidence: "High"
    });
    assert.strictEqual(out.analysisStatus, "Valid", `${sample.subtheme} should pass with explicit evidence: ${sample.text}`);
  }
});

test("Professional No-Show recognises did not even turn up", () => {
  const text = "The professional did not even turn up for the appointment.";
  const out = runParse(text, {
    theme: "Booking & Availability",
    subtheme: "Professional No-Show",
    sentiment: "Negative",
    quote: text,
    confidence: "High"
  });
  assert.strictEqual(out.analysisStatus, "Valid");
});


test("Professional No-Show recognises never shows up", () => {
  const text = "The professional never shows up for the confirmed appointment.";
  const out = runParse(text, {
    theme: "Booking & Availability",
    subtheme: "Professional No-Show",
    sentiment: "Negative",
    quote: text
  });
  assert.strictEqual(out.analysisStatus, "Valid");
});

test("Professional No-Show recognises repeated promises to visit without attendance", () => {
  const text = "The technician keeps promising to visit but never comes.";
  const out = runParse(text, {
    theme: "Booking & Availability",
    subtheme: "Professional No-Show",
    sentiment: "Negative",
    quote: text
  });
  assert.strictEqual(out.analysisStatus, "Valid");
});

test("Late Arrival does not pass on generic wait wording alone", () => {
  const cases = [
    "I had to wait for customer support to respond.",
    "I waited two hours for the technician, but no promised time was given."
  ];
  for (const text of cases) {
    const out = runParse(text, {
      theme: "Booking & Availability",
      subtheme: "Late Arrival",
      sentiment: "Negative",
      quote: text
    });
    assert.strictEqual(out.analysisStatus, "Incomplete", text);
  }
});

test("App Malfunction does not pass on a generic app mention", () => {
  const text = "The app is convenient and easy to use.";
  const out = runParse(text, {
    theme: "App & Technology",
    subtheme: "App Malfunction",
    sentiment: "Positive",
    quote: text
  });
  assert.strictEqual(out.analysisStatus, "Incomplete");
});

test("App Malfunction accepts an explicit app failure", () => {
  const text = "The app keeps crashing whenever I try to book.";
  const out = runParse(text, {
    theme: "App & Technology",
    subtheme: "App Malfunction",
    sentiment: "Negative",
    quote: text
  });
  assert.strictEqual(out.analysisStatus, "Valid");
});

test("Late Arrival accepts an explicit duration and promised-time breach", () => {
  for (const text of ["The technician arrived two hours late.", "The professional came after the promised time."]) {
    const out = runParse(text, {
      theme: "Booking & Availability",
      subtheme: "Late Arrival",
      sentiment: "Negative",
      quote: text
    });
    assert.strictEqual(out.analysisStatus, "Valid", text);
  }
});

test("App Malfunction accepts explicit loading failures", () => {
  for (const text of ["The app would not load.", "The app takes a lot of time to load."]) {
    const out = runParse(text, {
      theme: "App & Technology",
      subtheme: "App Malfunction",
      sentiment: "Negative",
      quote: text
    });
    assert.strictEqual(out.analysisStatus, "Valid", text);
  }
});

test("Unresolved Repair accepts electrician work that damages functioning switches", () => {
  const text = "The electrician came to fix one switch, but after his fixes the other working switches stopped functioning.";
  const out = runParse(text, {
    theme: "Service Experience",
    subtheme: "Unresolved Repair",
    sentiment: "Negative",
    quote: text
  });
  assert.strictEqual(out.analysisStatus, "Valid");
});

test("A clearly positive review labelled Negative is no longer accepted as Valid", () => {
  const text = "Excellent service. I recommend it.";
  const out = runParse(text, { theme: "Service Experience", subtheme: "Excellent Service", sentiment: "Negative", quote: text });
  assert.strictEqual(out.analysisStatus, "Incomplete");
  assert.ok(out.parseError.includes("clearly positive-only"));
});


test("Five-record live regression: subscription renewal is derived only from its own review and other four records stay correct", () => {
  const records = [
    {
      id: "2e796528-00eb-49e3-86a1-639ab67d7dc6",
      text: "The cleaning subscriptions were fairly prices which was the highlight of UC when compared to any other cleaning services and I booked a subscription but after the first time, they'll know that the customer would book again hence increased the price by almost 1500 when trying to renew the same plan. This is not I had expected from UC but at the end they show you their true color. PS: For the below response, the market standard rate cannot go from 2100 to 3400 in 2 months, people are not stupid.",
      llm: { theme: "Pricing & Transparency", subtheme: "Price Increase", sentiment: "Negative", trigger: "Not mentioned", quote: "increased the price by almost 1500 when trying to renew the same plan." }
    },
    {
      id: "816c9168-be90-4785-80ca-e9e1f5fd50a9",
      text: "I booked a service appointment for my refrigerator and paid the full amount, including the additional charges requested. However, the issue remains unresolved. Although a technician had already revisited once, the problem still wasn’t fixed, and I was told there would be no further visit and that a refund wasn’t possible. When I contacted customer care for help, they refused to assist and ended the call. This is not the kind of service I expected.",
      llm: { theme: "Service Experience", subtheme: "Unresolved Repair", sentiment: "Negative", trigger: "Subscription renewal", quote: "problem still wasn’t fixed" }
    },
    {
      id: "0e2f8bf4-38d6-4223-8d2d-99fa01be035c",
      text: "Twice it has happened - The help assigned didn't turn up and then we follow up with the support to reschedule the booking and wasting time. When we call assigned help, they say- 1. I cannot see the booking on my phone, 2. Next says - I am on leave today. The system needs to be improved. There should be a 2 way confirmation from the help, that she will arrive at scheduled time or not.",
      llm: { theme: "Booking & Availability", subtheme: "Professional No-Show", sentiment: "Negative", trigger: "Not mentioned", quote: "The help assigned didn't turn up" }
    },
    {
      id: "e99e89e6-b88c-499c-912e-3e1984af3bf5",
      text: "extremely helpful app for people of all ages, for young office goers, it is EXTREMELY helpful to get jobs done around the house quickly during downtime while for older people, the app interface is easy to use and the professionals provided by the app have good communication to make them understand what is required, what needs to be done and what is the ACTUAL scope of work. 10/10, highly recommend",
      llm: { theme: "Convenience", subtheme: "Ease of Use", sentiment: "Positive", trigger: "Not mentioned", quote: "the app interface is easy to use" }
    },
    {
      id: "52ab4fb5-6ce2-4c78-9027-66edab8c56ea",
      text: "Very disappointing experience with Urban Company's Bathroom Cleaning Service! They cancel bookings so casually without providing proper information or timely communication. This is extremely inconvenient, especially when you have urgent requirements and make plans based on a confirmed booking. My suggestion: Don't rely on Urban Company if you need a service urgently. They may cancel at the last minute, leaving you with no alternative. Very poor service and unreliable booking experience!",
      llm: { theme: "Booking & Availability", subtheme: "Booking Cancellation", sentiment: "Negative", trigger: "Subscription renewal", quote: "They cancel bookings so casually" }
    }
  ];
  const sources = records.map((record) => makeSource(record.text, { reviewId: record.id }));
  const llms = records.map((record) => makeLlm({ reviewId: record.id, ...record.llm }));
  const out = run(load("parse_analysis.js"), llms, (name) => ({ all: () => (name === "Limit" ? sources : []) }));

  assert.deepStrictEqual(out.map((row) => row.json.reviewId), records.map((record) => record.id));
  assert.strictEqual(out[0].json.trigger, "Subscription renewal", "explicit subscription + renewal in record 1 should be recovered");
  assert.strictEqual(out[0].json.quote, "increased the price by almost 1500 when trying to renew the same plan.");
  assert.strictEqual(out[0].json.analysisStatus, "Valid", "record 1 should no longer be incomplete when supplied with the exact quote");
  assert.strictEqual(out[1].json.trigger, "Not mentioned", "record 2 must reject record 1's trigger");
  assert.strictEqual(out[1].json.quote, "problem still wasn’t fixed");
  assert.strictEqual(out[1].json.analysisStatus, "Valid", "record 2 should retain its verified unresolved-repair evidence");
  assert.strictEqual(out[2].json.subtheme, "Professional No-Show", "record 3 classification remains intact");
  assert.strictEqual(out[2].json.analysisStatus, "Valid");
  assert.strictEqual(out[3].json.subtheme, "Ease of Use", "record 4 classification remains intact");
  assert.strictEqual(out[3].json.analysisStatus, "Valid");
  assert.strictEqual(out[4].json.trigger, "Not mentioned", "record 5 must reject subscription renewal");
  assert.strictEqual(out[4].json.repeatBookingImpact, "Unclear", "advice to other customers is not personal non-return intent");
  assert.strictEqual(out[4].json.nonReturnSignal, "Not mentioned");
});

test("Quote validation rejects explanatory prefixes but accepts the exact continuous source excerpt", () => {
  const text = "The cleaning subscriptions were fairly prices and I booked a subscription but increased the price by almost 1500 when trying to renew the same plan.";
  const exact = "increased the price by almost 1500 when trying to renew the same plan.";
  const common = { theme: "Pricing & Transparency", subtheme: "Price Increase", sentiment: "Negative", trigger: "Not mentioned" };
  const prefixed = runParse(text, { ...common, quote: "The reviewer says: " + exact });
  assert.strictEqual(prefixed.quote, "Not mentioned", "explanatory prefix is not part of the source review");
  assert.ok(prefixed.analysisStatus === "Incomplete");
  const verbatim = runParse(text, { ...common, quote: exact });
  assert.strictEqual(verbatim.quote, exact);
});

test("Subscription-renewal trigger requires explicit plan context and renewal in the same review", () => {
  const cases = [
    { text: "I booked a subscription and am trying to renew the same plan.", modelTrigger: "Not mentioned", expected: "Subscription renewal" },
    { text: "I have an active subscription for home services.", modelTrigger: "Subscription renewal", expected: "Not mentioned" },
    { text: "The refrigerator repair is unresolved after the technician revisited.", modelTrigger: "Subscription renewal", expected: "Not mentioned" },
    { text: "They cancelled my bathroom cleaning booking at the last minute.", modelTrigger: "Subscription renewal", expected: "Not mentioned" }
  ];
  for (const sample of cases) {
    const out = runParse(sample.text, {
      theme: sample.text.includes("refrigerator") ? "Service Experience" : sample.text.includes("bathroom") ? "Booking & Availability" : "Pricing & Transparency",
      subtheme: sample.text.includes("refrigerator") ? "Unresolved Repair" : sample.text.includes("bathroom") ? "Booking Cancellation" : "Price Increase",
      sentiment: "Negative",
      trigger: sample.modelTrigger,
      quote: sample.text
    });
    assert.strictEqual(out.trigger, sample.expected, sample.text);
  }
});

// ===================== Consolidated AI reliability correction (2026-12-05) =====================
const R_SUB = { id: "2e796528-00eb-49e3-86a1-639ab67d7dc6", text: "The cleaning subscriptions were fairly prices which was the highlight of UC when compared to any other cleaning services and I booked a subscription but after the first time, they'll know that the customer would book again hence increased the price by almost 1500 when trying to renew the same plan. This is not I had expected from UC but at the end they show you their true color. PS: For the below response, the market standard rate cannot go from 2100 to 3400 in 2 months, people are not stupid." };
const R_FRIDGE = { id: "816c9168-be90-4785-80ca-e9e1f5fd50a9", text: "I booked a service appointment for my refrigerator and paid the full amount, including the additional charges requested. However, the issue remains unresolved. Although a technician had already revisited once, the problem still wasn’t fixed, and I was told there would be no further visit and that a refund wasn’t possible. When I contacted customer care for help, they refused to assist and ended the call. This is not the kind of service I expected." };
const R_NOSHOW = { id: "0e2f8bf4-38d6-4223-8d2d-99fa01be035c", text: NOSHOW };
const R_POS = { id: "e99e89e6-b88c-499c-912e-3e1984af3bf5", text: "extremely helpful app for people of all ages, for young office goers, it is EXTREMELY helpful to get jobs done around the house quickly during downtime while for older people, the app interface is easy to use and the professionals provided by the app have good communication to make them understand what is required, what needs to be done and what is the ACTUAL scope of work. 10/10, highly recommend" };
const R_BATH = { id: "52ab4fb5-6ce2-4c78-9027-66edab8c56ea", text: "Very disappointing experience with Urban Company's Bathroom Cleaning Service! They cancel bookings so casually without providing proper information or timely communication. This is extremely inconvenient, especially when you have urgent requirements and make plans based on a confirmed booking. My suggestion: Don't rely on Urban Company if you need a service urgently. They may cancel at the last minute, leaving you with no alternative. Very poor service and unreliable booking experience!" };
const LLM_SUB = { theme: "Pricing & Transparency", subtheme: "Price Increase", sentiment: "Negative", trigger: "Subscription renewal", quote: "increased the price by almost 1500 when trying to renew the same plan." };
const LLM_FRIDGE = { theme: "Service Experience", subtheme: "Unresolved Repair", sentiment: "Negative", trigger: "Subscription renewal", quote: "problem still wasn’t fixed" };
const LLM_NOSHOW = { theme: "Booking & Availability", subtheme: "Professional No-Show", sentiment: "Negative", trigger: "Subscription renewal", quote: "The help assigned didn't turn up" };
const LLM_POS = { theme: "Convenience", subtheme: "Ease of Use", sentiment: "Positive", quote: "the app interface is easy to use" };
const LLM_BATH = { theme: "Booking & Availability", subtheme: "Booking Cancellation", sentiment: "Negative", trigger: "Subscription renewal", segmentContext: "Young working professionals in metro cities", quote: "They cancel bookings so casually" };
const batch = (records, llmOverrides, opts = {}) => {
  const sources = records.map((r) => makeSource(r.text, { reviewId: r.id }));
  const llms = records.map((r, i) => {
    const llm = makeLlm({ reviewId: r.id, ...llmOverrides[i] });
    if (opts.pairedItem) llm.pairedItem = opts.pairedItem[i];
    else if (!opts.noPairedItem) llm.pairedItem = { item: i };
    return llm;
  });
  return run(load("parse_analysis.js"), llms, (name) => ({ all: () => (name === "Limit" ? sources : []) })).map((row) => row.json);
};
const FIVE = [R_SUB, R_FRIDGE, R_NOSHOW, R_POS, R_BATH];
const FIVE_LLM = [LLM_SUB, LLM_FRIDGE, LLM_NOSHOW, LLM_POS, LLM_BATH];

test("Correlation: each response is accepted only against the review whose ID it echoes", () => {
  const out = batch(FIVE, FIVE_LLM);
  out.forEach((row, i) => {
    assert.strictEqual(row.reviewId, FIVE[i].id);
    assert.strictEqual(row.pairingStatus, "Verified");
    assert.strictEqual(row.echoedReviewId, FIVE[i].id);
    assert.strictEqual(row.pairingMethod, "pairedItem");
  });
});

test("Correlation: deliberately mismatched review IDs are quarantined, never written against another review", () => {
  // Responses arrive swapped: response 0 echoes review 1's ID and vice versa.
  const out = batch([R_SUB, R_FRIDGE], [{ ...LLM_SUB, reviewId: R_FRIDGE.id }, { ...LLM_FRIDGE, reviewId: R_SUB.id }]);
  for (const [i, row] of out.entries()) {
    assert.strictEqual(row.pairingStatus, "Pairing error");
    assert.strictEqual(row.analysisStatus, "Incomplete");
    assert.strictEqual(row.reviewId, [R_SUB, R_FRIDGE][i].id, "source identity is preserved");
    for (const key of ["theme", "subtheme", "sentiment", "quote", "trigger", "experience", "painPoint"]) assert.strictEqual(row[key], "Not mentioned", key);
    assert.ok(row.parseError.startsWith("Pairing error:") && row.parseError.includes("belongs to original item"));
    assert.ok(row.humanReviewFlag.includes("Pairing error"));
    assert.ok(row.rawLLMResponse.includes("Unresolved Repair") || row.rawLLMResponse.includes("Price Increase"), "raw output stays internal for audit");
  }
  const evidence = run(load("evidence_log.js"), out.map((json) => ({ json }))).map((r) => r.json);
  assert.ok(evidence.every((r) => r.Theme === "Not mentioned" && r.EvidenceQuote === "Not mentioned" && r.Subtheme === "Not mentioned"));
  assert.strictEqual(run(load("aggregate_results.js"), out.map((json) => ({ json }))).length, 0);
});

test("Correlation: a missing, empty or unknown reviewId quarantines the response", () => {
  for (const bad of [undefined, "", null, "totally-unknown-id"]) {
    const llm = makeLlm({ ...LLM_FRIDGE, reviewId: bad });
    const parsed = JSON.parse(llm.json.text);
    if (bad === undefined) delete parsed.reviewId;
    llm.json.text = JSON.stringify(parsed);
    const out = rawRun(load("parse_analysis.js"), [llm], (n) => ({ all: () => (n === "Limit" ? [makeSource(R_FRIDGE.text, { reviewId: R_FRIDGE.id })] : []) }))[0].json;
    assert.strictEqual(out.pairingStatus, "Pairing error", String(bad));
    assert.strictEqual(out.analysisStatus, "Incomplete");
    assert.strictEqual(out.theme, "Not mentioned");
  }
});

test("Correlation: an unparseable response stays 'Parse failed' and carries no analysis", () => {
  const out = rawRun(load("parse_analysis.js"), [{ json: { text: "not json at all" } }], (n) => ({ all: () => (n === "Limit" ? [makeSource("Some review text.")] : []) }))[0].json;
  assert.strictEqual(out.analysisStatus, "Parse failed");
  assert.strictEqual(out.theme, "Not mentioned");
});

test("Correlation: missing, ambiguous, invalid and out-of-range pairedItem links are quarantined", () => {
  const source = [makeSource(R_FRIDGE.text, { reviewId: R_FRIDGE.id })];
  const candidates = [
    {},
    { pairedItem: [] },
    { pairedItem: [{ item: 0 }, { item: 0 }] },
    { pairedItem: { item: 0, input: 1 } },
    { pairedItem: { item: 9 } },
    { pairedItem: { item: "0" } }
  ];
  for (const metadata of candidates) {
    const item = { ...makeLlm({ reviewId: R_FRIDGE.id, ...LLM_FRIDGE }), ...metadata };
    const row = rawRun(load("parse_analysis.js"), [item], (n) => ({ all: () => (n === "Limit" ? source : []) }))[0].json;
    assert.strictEqual(row.pairingStatus, "Pairing error", JSON.stringify(metadata));
    assert.strictEqual(row.analysisStatus, "Incomplete");
    assert.strictEqual(row.pairingMethod, "unavailable");
    assert.strictEqual(row.reviewId, "UNPAIRED-1");
    assert.strictEqual(row.reviewText, "");
    assert.strictEqual(row.theme, "Not mentioned");
  }
});

test("Correlation: n8n pairedItem metadata is used when present and the echoed ID still has to match", () => {
  // Chain output order differs from Limit order, but pairedItem identifies the true source item.
  const sources = [R_SUB, R_FRIDGE].map((r) => makeSource(r.text, { reviewId: r.id }));
  const reordered = [
    { ...makeLlm({ reviewId: R_FRIDGE.id, ...LLM_FRIDGE }), pairedItem: { item: 1 } },
    { ...makeLlm({ reviewId: R_SUB.id, ...LLM_SUB }), pairedItem: { item: 0 } }
  ];
  const ok = run(load("parse_analysis.js"), reordered, (n) => ({ all: () => (n === "Limit" ? sources : []) })).map((r) => r.json);
  assert.deepStrictEqual(ok.map((r) => r.reviewId), [R_FRIDGE.id, R_SUB.id]);
  assert.ok(ok.every((r) => r.pairingMethod === "pairedItem" && r.pairingStatus === "Verified"));
  assert.ok(ok[0].auditWarnings.includes("pairedItem link (1) differs from array position (0)"));
  assert.strictEqual(ok[0].subtheme, "Unresolved Repair");
  assert.strictEqual(ok[1].subtheme, "Price Increase");
  // pairedItem points at the wrong source for this echoed ID -> quarantined, not rescued by position.
  const wrong = [{ ...makeLlm({ reviewId: R_SUB.id, ...LLM_SUB }), pairedItem: { item: 1 } }];
  const bad = run(load("parse_analysis.js"), wrong, (n) => ({ all: () => (n === "Limit" ? sources : []) }))[0].json;
  assert.strictEqual(bad.pairingStatus, "Pairing error");
  assert.strictEqual(bad.reviewId, R_FRIDGE.id);
  assert.strictEqual(bad.theme, "Not mentioned");
});

test("Correlation: a response with no original review (extra/shifted output) is quarantined as UNPAIRED", () => {
  const out = rawRun(load("parse_analysis.js"), [makeLlm({ reviewId: "r1" }), makeLlm({ reviewId: "r2" })], (n) => ({ all: () => (n === "Limit" ? [makeSource("The service was late")] : []) })).map((r) => r.json);
  assert.strictEqual(out[0].pairingStatus, "Pairing error", "matching array position and echoed ID cannot replace pairedItem");
  assert.strictEqual(out[0].pairingMethod, "unavailable");
  assert.strictEqual(out[0].reviewId, "UNPAIRED-1");
  assert.strictEqual(out[0].reviewText, "");
  assert.strictEqual(out[1].pairingStatus, "Pairing error");
  assert.strictEqual(out[1].reviewId, "UNPAIRED-2");
  assert.strictEqual(out[1].reviewText, "");
});

test("Correlation: reviewId and audit fields never reach the Evidence Log (25 columns) or aggregates", () => {
  const out = batch(FIVE, FIVE_LLM);
  const evidence = run(load("evidence_log.js"), out.map((json) => ({ json }))).map((r) => r.json);
  assert.strictEqual(Object.keys(evidence[0]).length, 25);
  assert.deepStrictEqual(Object.keys(evidence[0]), ["ReviewID", "ReviewText", "Source", "Date", "ReviewURL", "Rating", "Theme", "Subtheme", "Sentiment", "CustomerNeed", "Expectation", "Trigger", "PainPoint", "Experience", "RepeatBookingImpact", "RepeatBookingReason", "NonReturnSignal", "ReturnBehaviour", "Alternative", "UnmetNeed", "SegmentContext", "OpportunityScore", "EvidenceQuote", "Confidence", "HumanReviewFlag"]);
  const blob = JSON.stringify(evidence);
  for (const internal of ["pairingStatus", "pairingMethod", "echoedReviewId", "auditWarnings", "rawLLMResponse"]) assert.ok(!blob.includes(internal), internal);
  const agg = run(load("aggregate_results.js"), out.map((json) => ({ json })));
  assert.ok(!JSON.stringify(agg).includes("auditWarnings") && !JSON.stringify(agg).includes("echoedReviewId"));
});

test("Prompt requires the reviewId echo and the workflow embeds it", () => {
  const prompt = load("prompt.txt");
  for (const phrase of ["REVIEW ID ECHO", "\"reviewId\": \"{{ $json.reviewId }}\"", "exactly these 20 keys", "Review ID: {{ $json.reviewId }}"]) assert.ok(prompt.includes(phrase), phrase);
  const wf = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "Urban Company Customer Discovery Engine FINAL - PART 1 COMPLETE.json"), "utf8"));
  assert.strictEqual(wf.nodes.find((n) => n.name === "Basic LLM Chain").parameters.text, "=" + prompt);
  assert.strictEqual(wf.nodes.find((n) => n.name === "Ollama Chat Model").parameters.model, "qwen2.5:3b");
});

// ---- Five supplied real reviews ----
test("Five-case regression 1: subscription price increase is Valid, renewal trigger grounded, exact quote kept", () => {
  const r = batch(FIVE, FIVE_LLM)[0];
  assert.strictEqual(r.analysisStatus, "Valid");
  assert.strictEqual(r.theme, "Pricing & Transparency");
  assert.strictEqual(r.subtheme, "Price Increase");
  assert.strictEqual(r.sentiment, "Negative");
  assert.strictEqual(r.trigger, "Subscription renewal");
  assert.strictEqual(r.quote, "increased the price by almost 1500 when trying to renew the same plan.");
  assert.ok(R_SUB.text.includes(r.quote));
  // Also Valid when the model omitted the optional trigger entirely (trigger is recovered from this review's own evidence).
  const omitted = batch([R_SUB], [{ ...LLM_SUB, trigger: "Not mentioned" }])[0];
  assert.strictEqual(omitted.analysisStatus, "Valid");
  assert.strictEqual(omitted.trigger, "Subscription renewal");
});

test("Five-case regression 2: unresolved refrigerator repair rejects the renewal trigger and keeps its quote", () => {
  const r = batch(FIVE, FIVE_LLM)[1];
  assert.strictEqual(r.analysisStatus, "Valid");
  assert.strictEqual(r.theme, "Service Experience");
  assert.strictEqual(r.subtheme, "Unresolved Repair");
  assert.strictEqual(r.sentiment, "Negative");
  assert.strictEqual(r.trigger, "Not mentioned");
  assert.strictEqual(r.quote, "problem still wasn’t fixed");
  assert.ok(r.auditWarnings.includes("Unsupported optional field 'trigger'"));
});

test("Five-case regression 3: professional no-show rejects the renewal trigger and keeps its quote", () => {
  const r = batch(FIVE, FIVE_LLM)[2];
  assert.strictEqual(r.analysisStatus, "Valid");
  assert.strictEqual(r.theme, "Booking & Availability");
  assert.strictEqual(r.subtheme, "Professional No-Show");
  assert.strictEqual(r.sentiment, "Negative");
  assert.strictEqual(r.trigger, "Not mentioned");
  assert.strictEqual(r.quote, "The help assigned didn't turn up");
});

test("Five-case regression 4: positive app-usability review is Valid/Positive and invented complaints are blanked", () => {
  const r = batch([R_POS], [{ ...LLM_POS, experience: "Technician was rude, the repair was unsuccessful and support refused to help", painPoint: "Rude professional and unsuccessful repair" }])[0];
  assert.strictEqual(r.analysisStatus, "Valid");
  assert.strictEqual(r.theme, "Convenience");
  assert.strictEqual(r.subtheme, "Ease of Use");
  assert.strictEqual(r.sentiment, "Positive");
  assert.strictEqual(r.quote, "the app interface is easy to use");
  assert.strictEqual(r.experience, "Not mentioned");
  assert.strictEqual(r.painPoint, "Not mentioned");
  assert.ok(R_POS.text.includes(r.quote));
});

test("Five-case regression 5: bathroom cancellation blanks unsupported trigger and segmentContext and stays Valid", () => {
  const r = batch(FIVE, FIVE_LLM)[4];
  assert.strictEqual(r.analysisStatus, "Valid");
  assert.strictEqual(r.theme, "Booking & Availability");
  assert.strictEqual(r.subtheme, "Booking Cancellation");
  assert.strictEqual(r.sentiment, "Negative");
  assert.strictEqual(r.trigger, "Not mentioned");
  assert.strictEqual(r.segmentContext, "Not mentioned");
  assert.strictEqual(r.quote, "They cancel bookings so casually");
  assert.strictEqual(r.repeatBookingImpact, "Unclear", "advice to other customers is not the reviewer's own non-return");
  assert.strictEqual(r.nonReturnSignal, "Not mentioned");
  assert.ok(r.auditWarnings.includes("'segmentContext'") && r.auditWarnings.includes("'trigger'"));
});

test("Five-case regression: all five are Valid, positive review is not Negative, and aggregates count all five", () => {
  const out = batch(FIVE, FIVE_LLM);
  assert.deepStrictEqual(out.map((r) => r.analysisStatus), ["Valid", "Valid", "Valid", "Valid", "Valid"]);
  const agg = run(load("aggregate_results.js"), out.map((json) => ({ json })));
  assert.strictEqual(agg.reduce((n, g) => n + g.json.Mentions, 0), 5);
});

// ---- Sentiment contradiction safeguards ----
test("Sentiment: positive-only review labelled Negative is Incomplete, label is preserved, and it is excluded from aggregates", () => {
  const r = batch([R_POS], [{ ...LLM_POS, sentiment: "Negative" }])[0];
  assert.strictEqual(r.analysisStatus, "Incomplete");
  assert.strictEqual(r.sentiment, "Negative", "no silent overwrite with a guessed sentiment");
  assert.ok(r.parseError.includes("clearly positive-only"));
  assert.ok(r.humanReviewFlag.startsWith("Review - Incomplete"));
  assert.strictEqual(run(load("aggregate_results.js"), [{ json: r }]).length, 0);
});

test("Sentiment: negative-only review labelled Positive is Incomplete and excluded from valid aggregates and bias counts", () => {
  const r = batch([R_FRIDGE], [{ ...LLM_FRIDGE, sentiment: "Positive" }])[0];
  assert.strictEqual(r.analysisStatus, "Incomplete");
  assert.strictEqual(r.sentiment, "Positive");
  assert.ok(r.parseError.includes("clearly negative-only"));
  assert.strictEqual(run(load("aggregate_results.js"), [{ json: r }]).length, 0);
  const counts = { "Get row(s) in sheet": 1, "Clean Reviews": 1, "Remove Duplicates": 1, "Filter InstaHelp": 1, Limit: 1 };
  const bias = run(load("bias_analysis.js"), [{ json: r }], (n) => ({ all: () => Array.from({ length: counts[n] ?? 0 }, () => ({ json: {} })) }))[0].json;
  assert.strictEqual(bias.TotalAnalyzedReviews, 0);
  assert.strictEqual(bias.PositiveReviews, 0);
});

test("Sentiment: contradiction checks do not fire on correctly labelled clear reviews", () => {
  assert.strictEqual(batch([R_POS], [LLM_POS])[0].analysisStatus, "Valid");
  assert.strictEqual(batch([R_FRIDGE], [LLM_FRIDGE])[0].analysisStatus, "Valid");
  assert.strictEqual(batch([R_BATH], [LLM_BATH])[0].analysisStatus, "Valid");
});

test("Sentiment: mixed, negated, sarcastic and ambiguous language is not flattened or flagged by keyword rules", () => {
  const cases = [
    { text: "The app is easy to use, but the technician did not show up.", sentiment: "Mixed", theme: "Booking & Availability", subtheme: "Professional No-Show" },
    { text: "The app is easy to use, but the technician did not show up.", sentiment: "Negative", theme: "Booking & Availability", subtheme: "Professional No-Show" },
    { text: "The app is easy to use, but the technician did not show up.", sentiment: "Positive", theme: "Booking & Availability", subtheme: "Professional No-Show" },
    { text: "The cleaning was not bad and the app is easy to use.", sentiment: "Positive", theme: "Convenience", subtheme: "Ease of Use" },
    { text: "No issues at all, the app is easy to use.", sentiment: "Positive", theme: "Convenience", subtheme: "Ease of Use" },
    { text: "The app is easy to use, not complicated at all.", sentiment: "Positive", theme: "Convenience", subtheme: "Ease of Use" },
    { text: "Wonderful, another cancellation.", sentiment: "Negative", theme: "Booking & Availability", subtheme: "Booking Cancellation" },
    { text: "Wonderful, another cancellation.", sentiment: "Positive", theme: "Booking & Availability", subtheme: "Booking Cancellation" },
    { text: "Not bad: no cancellation this time, and the booking process is easy.", sentiment: "Positive", theme: "Convenience", subtheme: "Ease of Use" }
  ];
  for (const c of cases) {
    const out = runParse(c.text, { theme: c.theme, subtheme: c.subtheme, sentiment: c.sentiment, quote: c.text });
    assert.ok(!out.parseError.includes("Sentiment contradiction"), `${c.sentiment}: ${c.text}`);
    assert.strictEqual(out.sentiment, c.sentiment, "model label preserved");
  }
});

// ---- Subscription / renewal grounding ----
test("Subscription renewal: equivalent wording is accepted only when both subscription and renewal context are present", () => {
  const accepted = [
    "I subscribed to the cleaning plan and when renewing it they raised the price.",
    "My subscriptions were renewed at a higher rate.",
    "The plan renewal cost jumped.",
    "When I tried to renew the same plan the price went up.",
    "They auto-renewed my membership without asking."
  ];
  const rejected = [
    "I subscribed to the monthly cleaning service and it was fine.",
    "I plan to renew my passport and I booked a cleaner.",
    "We made plans around the booking and the professional cancelled.",
    "The technician renewed the filter but it still leaks.",
    "The refrigerator repair is unresolved after two visits."
  ];
  for (const text of accepted) {
    const out = runParse(text, { theme: "Pricing & Transparency", subtheme: "Price Increase", sentiment: "Negative", trigger: "Subscription renewal", quote: text });
    assert.strictEqual(out.trigger, "Subscription renewal", text);
    const omitted = runParse(text, { theme: "Pricing & Transparency", subtheme: "Price Increase", sentiment: "Negative", trigger: "Not mentioned", quote: text });
    assert.strictEqual(omitted.trigger, "Subscription renewal", "recovered: " + text);
  }
  for (const text of rejected) {
    for (const modelTrigger of ["Subscription renewal", "Renewing the subscription plan", "Not mentioned"]) {
      const out = runParse(text, { theme: "Service Experience", subtheme: "Unresolved Repair", sentiment: "Negative", trigger: modelTrigger, quote: text });
      assert.strictEqual(out.trigger, "Not mentioned", `${modelTrigger} :: ${text}`);
    }
  }
});

test("Subscription renewal: other reviews in the same batch never inherit the trigger", () => {
  const out = batch(FIVE, FIVE_LLM);
  assert.deepStrictEqual(out.map((r) => r.trigger), ["Subscription renewal", "Not mentioned", "Not mentioned", "Not mentioned", "Not mentioned"]);
});

// ---- Core vs optional validation ----
test("Validation: unsupported optional fields are blanked individually and never invalidate a sound core analysis", () => {
  const text = "The technician arrived two hours late.";
  const out = runParse(text, {
    theme: "Booking & Availability", subtheme: "Late Arrival", sentiment: "Negative", quote: "The technician arrived two hours late.",
    customerNeed: "Wants a refund and a rude technician replaced", expectation: "Subscription renewed on time", trigger: "Subscription renewal",
    painPoint: "Damaged furniture", experience: "Booked again and was cancelled", unmetNeed: "Not mentioned", alternative: "Switched to a local competitor", segmentContext: "Senior citizens"
  });
  assert.strictEqual(out.analysisStatus, "Valid");
  for (const key of ["customerNeed", "expectation", "trigger", "painPoint", "experience", "alternative", "segmentContext"]) assert.strictEqual(out[key], "Not mentioned", key);
  assert.ok(out.auditWarnings.includes("Model value:"), "audit trail keeps what the model said");
  const evidence = run(load("evidence_log.js"), [{ json: out }])[0].json;
  assert.ok(!/Damaged furniture|Senior citizens|local competitor/.test(JSON.stringify(evidence)), "rejected model content is not exposed as evidence");
});

test("Validation: missing optional keys are normalised; missing or placeholder core keys remain failures", () => {
  const text = "The technician arrived two hours late.";
  const make = (mutate) => {
    const llm = makeLlm({ theme: "Booking & Availability", subtheme: "Late Arrival", sentiment: "Negative", quote: text });
    const parsed = JSON.parse(llm.json.text);
    mutate(parsed);
    llm.json.text = JSON.stringify(parsed);
    return run(load("parse_analysis.js"), [llm], (n) => ({ all: () => (n === "Limit" ? [makeSource(text)] : []) }))[0].json;
  };
  const noOptional = make((p) => { for (const k of ["customerNeed", "expectation", "trigger", "painPoint", "experience", "unmetNeed", "alternative", "segmentContext"]) delete p[k]; });
  assert.strictEqual(noOptional.analysisStatus, "Valid");
  assert.strictEqual(noOptional.segmentContext, "Not mentioned");
  assert.ok(noOptional.auditWarnings.includes("Optional fields missing"));
  const noDerived = make((p) => { delete p.severity; delete p.confidence; delete p.opportunityScore; });
  assert.strictEqual(noDerived.analysisStatus, "Valid");
  assert.strictEqual(noDerived.severity, 2, "severity stays deterministic");
  for (const key of ["theme", "subtheme", "sentiment", "quote"]) {
    const out = make((p) => { delete p[key]; });
    assert.strictEqual(out.analysisStatus, "Incomplete", "missing core key " + key);
    assert.ok(out.parseError.includes("Missing core fields: " + key));
    const ph = make((p) => { p[key] = "REPLACE"; });
    assert.strictEqual(ph.analysisStatus, "Incomplete", "placeholder core key " + key);
  }
});

test("Validation: a fabricated experience is rejected from every field that reaches Evidence_Log", () => {
  const out = runParse(R_NOSHOW.text, { ...LLM_NOSHOW, trigger: "Not mentioned", experience: "The technician repaired the geyser and refunded the customer", painPoint: "Technician damaged the wall" });
  assert.strictEqual(out.experience, "Not mentioned");
  assert.strictEqual(out.painPoint, "Not mentioned");
  assert.strictEqual(out.analysisStatus, "Valid");
  const sheet = run(load("evidence_log.js"), [{ json: out }])[0].json;
  assert.ok(!/repaired|refunded|damaged/i.test(sheet.Experience + sheet.PainPoint));
});

test("Validation: a genuine, grounded experience is still kept", () => {
  const out = runParse(R_NOSHOW.text, { ...LLM_NOSHOW, trigger: "Not mentioned", experience: "The assigned help did not turn up twice and the customer followed up with support to reschedule" });
  assert.ok(out.experience.startsWith("The assigned help did not turn up"));
});

test("Evidence standards stay strict: quote must be exact and relevant, core defects still make records Incomplete", () => {
  const nonVerbatim = runParse(R_FRIDGE.text, { ...LLM_FRIDGE, quote: "The problem was still not fixed" });
  assert.strictEqual(nonVerbatim.analysisStatus, "Incomplete");
  assert.strictEqual(nonVerbatim.quote, "Not mentioned");
  const irrelevant = runParse(R_FRIDGE.text, { ...LLM_FRIDGE, quote: "This is not the kind of service I expected." });
  assert.strictEqual(irrelevant.analysisStatus, "Incomplete");
  assert.strictEqual(irrelevant.quote, "Not mentioned");
  const prefixed = runParse(R_SUB.text, { ...LLM_SUB, reviewId: "r1", quote: "The reviewer says: " + LLM_SUB.quote });
  assert.strictEqual(prefixed.quote, "Not mentioned");
  const unsupportedSub = runParse(R_POS.text, { theme: "Booking & Availability", subtheme: "Professional No-Show", sentiment: "Positive", quote: "the app interface is easy to use" });
  assert.strictEqual(unsupportedSub.analysisStatus, "Incomplete");
  const badTheme = runParse(R_POS.text, { ...LLM_POS, theme: "Astrology" });
  assert.strictEqual(badTheme.analysisStatus, "Incomplete");
  const negated = runParse("The technician was not a no-show and arrived on time.", { theme: "Booking & Availability", subtheme: "Professional No-Show", sentiment: "Positive", quote: "The technician was not a no-show" });
  assert.strictEqual(negated.analysisStatus, "Incomplete");
});

test("Aggregates: Incomplete, Parse-failed and pairing-error records never enter valid aggregates or valid bias counts", () => {
  const good = batch([R_FRIDGE], [LLM_FRIDGE])[0];
  const contradiction = batch([R_POS], [{ ...LLM_POS, sentiment: "Negative" }])[0];
  const paired = batch([R_SUB], [{ ...LLM_SUB, reviewId: "other" }])[0];
  const failed = run(load("parse_analysis.js"), [{ json: { text: "oops" } }], (n) => ({ all: () => (n === "Limit" ? [makeSource("x y z")] : []) }))[0].json;
  const rows = [good, contradiction, paired, failed].map((json) => ({ json }));
  const agg = run(load("aggregate_results.js"), rows);
  assert.strictEqual(agg.reduce((n, g) => n + g.json.Mentions, 0), 1);
  const counts = { "Get row(s) in sheet": 4, "Clean Reviews": 4, "Remove Duplicates": 4, "Filter InstaHelp": 4, Limit: 4 };
  const bias = run(load("bias_analysis.js"), rows, (n) => ({ all: () => Array.from({ length: counts[n] ?? 0 }, () => ({ json: {} })) }))[0].json;
  assert.strictEqual(bias.TotalAnalyzedReviews, 1);
  assert.ok(bias.SentimentDistribution.includes("2 incomplete and 1 parse-failed"));
});

test("Protected structure: three Google Sheets schemas, mappings, IDs and non-Parse code nodes are unchanged", () => {
  const wfPath = path.join(__dirname, "..", "Urban Company Customer Discovery Engine FINAL - PART 1 COMPLETE.json");
  const wf = JSON.parse(fs.readFileSync(wfPath, "utf8"));
  const baseline = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "..", "audit", "protected_baseline.json"), "utf8"));
  const nodes = Object.fromEntries(wf.nodes.map((n) => [n.name, n]));
  const cols = (n) => nodes[n].parameters.columns.schema.map((c) => c.id);
  assert.strictEqual(cols("Evidence-Log").length, 25);
  assert.strictEqual(cols("Analysis_Results").length, 16);
  assert.strictEqual(cols("Bias_Analysis").length, 7);
  assert.strictEqual(nodes["Evidence-Log"].parameters.documentId.value, "1azR57gJ_zqfgTLjOerVBDwvM_DdFanvltB5T-uFpgbM");
  assert.strictEqual(nodes["Evidence-Log"].parameters.sheetName.value, 1976176057);
  assert.strictEqual(nodes["Analysis_Results"].parameters.sheetName.value, 1337009349);
  assert.strictEqual(nodes["Bias_Analysis"].parameters.sheetName.value, 323234519);
  assert.strictEqual(nodes.Limit.parameters.maxItems, 600);
  assert.deepStrictEqual(wf.connections, baseline.workflow.connections);
  for (const [id, b] of Object.entries(baseline.nodes)) {
    const n = wf.nodes.find((x) => x.id === id);
    assert.ok(n, id);
    if (b.name === "Basic LLM Chain") continue; // prompt text is the only permitted change; the rest is checked by verify_protected_structures.py
    const { jsCode, ...rest } = n.parameters;
    const { jsCode: _j, ...baseRest } = b.parameters;
    assert.deepStrictEqual(rest, baseRest, b.name);
  }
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
