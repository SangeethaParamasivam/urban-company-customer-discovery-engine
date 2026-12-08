const cleanText = (value) => String(value ?? "")
  .replace(/\r?\n/g, " ")
  .replace(/\s+/g, " ")
  .trim();

const stableHash = (text) => {
  let hash = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return "hash_" + hash.toString(36);
};

const extractReviewId = (value) => {
  const text = String(value ?? "").trim();
  if (!text) return "";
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
  if (/^url_/i.test(text)) return extractReviewId(text.slice(4));
  if (/^https?:\/\//i.test(text)) return "";
  return text;
};

const isEarningsCall = (value) => /earnings?\s*call|investor\s*call|transcript/i.test(String(value ?? ""));
const isQuickService = (value) => /insta\s*-?\s*(?:help|maid|active)/i.test(String(value ?? ""));

const cleaned = items.map((item) => {
  const rawTitle = item.json.Title ?? "";
  const rawReview = item.json.Review ?? "";
  const title = cleanText(rawTitle);
  const review = cleanText(rawReview);
  const reviewText = cleanText([title, review].filter(Boolean).join(" "));
  const rawReviewUrl = item.json["Review URL"] ?? item.json.reviewUrl ?? item.json.ReviewURL ?? "";
  const reviewUrl = cleanText(rawReviewUrl);
  if (!reviewText) return null;

  const rawSource = item.json.Source ?? item.json.source ?? "";
  const source = cleanText(rawSource);
  if (isEarningsCall(source)) return null;

  const rawRating = item.json.Rating ?? item.json.rating ?? "";
  const ratingText = String(rawRating).trim();
  const ratingNumber = Number(ratingText);
  const rating = ratingText === "" ? "" : (Number.isFinite(ratingNumber) ? ratingNumber : ratingText);

  const rawDate = item.json.Date ?? item.json.date ?? "";
  const date = cleanText(rawDate);

  const existingId = item.json.reviewId ?? item.json.review_id ?? item.json.ID ?? item.json["Review ID"];
  const reviewIdFromField = extractReviewId(existingId);
  const reviewIdFromUrl = extractReviewId(reviewUrl);
  const dedupeSeed = [source, date, String(rating), title, review].join("|");
  const reviewId = reviewIdFromField || reviewIdFromUrl || stableHash(dedupeSeed);

  return { json: {
    reviewId,
    reviewText,
    rating,
    source,
    date,
    reviewUrl,
    helpfulVotes: item.json["Helpful votes"] ?? item.json.helpfulVotes ?? 0,
    quickService: isQuickService(reviewText),
    sourceTitle: String(rawTitle ?? ""),
    sourceReview: String(rawReview ?? ""),
    sourceRating: ratingText,
    sourceSource: String(rawSource ?? ""),
    sourceDate: String(rawDate ?? ""),
    sourceReviewUrl: String(rawReviewUrl ?? "")
  }};
}).filter(Boolean);

if (items.length && cleaned.length === 0) {
  throw new Error("Clean Reviews produced 0 usable records; check source headers (Title, Review, Review URL, Rating, Source, Date).");
}

return cleaned;
