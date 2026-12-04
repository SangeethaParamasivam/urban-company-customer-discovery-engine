const extractReviewId = (reviewId, reviewUrl) => {
  const clean = (value) => String(value ?? "").trim();
  for (const candidate of [reviewId, reviewUrl]) {
    const text = clean(candidate);
    if (!text) continue;
    const param = text.match(/[?&]reviewId=([^&]+)/i);
    if (param) {
      try { return decodeURIComponent(param[1]); }
      catch { return param[1]; }
    }
    const path = text.match(/\/reviews\/([^/?#]+)/i);
    if (path) {
      try { return decodeURIComponent(path[1]); }
      catch { return path[1]; }
    }
  }
  const id = clean(reviewId);
  if (id && !/^https?:\/\//i.test(id)) return id.startsWith("url_") ? id.slice(4) : id;
  return "";
};

return items.map((item, index) => {
  const j = item.json;
  const resolvedId = extractReviewId(j.reviewId, j.reviewUrl);

  return { json: {
    ReviewID: resolvedId || `Review-${index + 1}`,
    ReviewText: j.reviewText || "",
    Source: j.source || "",
    Date: j.date || "",
    ReviewURL: j.reviewUrl || "",
    Rating: j.rating ?? "",
    Theme: j.theme || "Not mentioned",
    Subtheme: j.subtheme || "Not mentioned",
    Sentiment: j.sentiment || "Not mentioned",
    CustomerNeed: j.customerNeed || "",
    Expectation: j.expectation || "",
    Trigger: j.trigger || "",
    PainPoint: j.painPoint || "",
    Experience: j.experience || "",
    RepeatBookingImpact: j.repeatBookingImpact || "Unclear",
    RepeatBookingReason: j.repeatBookingReason || "",
    NonReturnSignal: j.nonReturnSignal || "",
    ReturnBehaviour: j.returnBehaviour || "",
    Alternative: j.alternative || "",
    UnmetNeed: j.unmetNeed || "",
    SegmentContext: j.segmentContext || "",
    OpportunityScore: j.opportunityScore ?? "Not scored",
    EvidenceQuote: j.quote || "",
    Confidence: j.confidence || "Low",
    HumanReviewFlag: j.humanReviewFlag ?? ""
  }};
});
