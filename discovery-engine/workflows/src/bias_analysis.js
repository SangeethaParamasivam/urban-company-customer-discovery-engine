const received = $("Get row(s) in sheet").all().length;
const cleanedCount = $("Clean Reviews").all().length;
const deduplicated = $("Remove Duplicates").all().length;
const filtered = $("Filter InstaHelp").all().length;
const processedByLlm = $("Limit").all().length;

const droppedDuringCleaning = Math.max(0, received - cleanedCount);
const duplicatesRemoved = Math.max(0, cleanedCount - deduplicated);
const instaHelpExcluded = Math.max(0, deduplicated - filtered);
const limitTruncated = filtered > processedByLlm;
const truncatedCount = Math.max(0, filtered - processedByLlm);

let valid = 0;
let incomplete = 0;
let failed = 0;
let negative = 0;
let positive = 0;
let neutral = 0;

function normKey(v) {
  return String(v ?? "").replace(/\s+/g, " ").trim().toLowerCase();
}

for (const item of items) {
  const j = item.json;
  const status = String(j.analysisStatus ?? "");
  if (status !== "Valid") {
    if (status === "Incomplete") incomplete++;
    else failed++;
    continue;
  }

  valid++;
  const sentiment = normKey(j.sentiment);
  if (sentiment.includes("negative")) negative++;
  else if (sentiment.includes("positive")) positive++;
  else neutral++;
}

const total = valid;
const pct = (n) => total ? ((n / total) * 100).toFixed(1) : "0.0";

const distribution = total
  ? `${total} valid analyses included: ${negative} negative (${pct(negative)}%), ${positive} positive (${pct(positive)}%), ${neutral} neutral or mixed/unclear (${pct(neutral)}%). ${incomplete} incomplete and ${failed} parse-failed analysis record(s) were excluded from these sentiment counts.`
  : `No valid analysis records were available. ${incomplete} incomplete and ${failed} parse-failed analysis record(s) were excluded.`;

const limitNote = limitTruncated
  ? `The configured LLM limit truncated ${truncatedCount} filtered record(s); possible truncation affects coverage.`
  : "The configured LLM limit did not truncate the filtered set.";

const bias =
  "Public review data is self-selected and may overrepresent customers with strong positive or negative experiences. " +
  "Reviews cannot identify customers who silently did not return, and sentiment cannot establish actual 90-day repeat booking. " +
  `Processing counts: ${received} records received; ${droppedDuringCleaning} dropped during cleaning (including non-customer records); ` +
  `${duplicatesRemoved} duplicates removed; ${instaHelpExcluded} quick-service (InstaHelp-family) records excluded; ` +
  `${processedByLlm} records processed by the LLM; ${valid} valid analyses; ${incomplete} incomplete; ${failed} parse failed. ` +
  `${limitNote}`;

return [{
  json: {
    TotalAnalyzedReviews: total,
    NegativeReviews: negative,
    PositiveReviews: positive,
    NeutralReviews: neutral,
    SentimentDistribution: distribution,
    BiasObservation: bias,
    ValidationMethod:
      "Audit AI classifications against original review text, verify quoted evidence, compare findings with customer survey/interview responses, and use booking data to validate actual repeat behaviour."
  }
}];
