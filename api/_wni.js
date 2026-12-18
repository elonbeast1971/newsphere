const WNI_QUERY = `*[_type == "wniArticle" && status == "published" && editorialApproval.status == "approved" && verification.status == "verified" && defined(slug.current) && (!defined($slug) || slug.current == $slug)] | order(publishedAt desc)[0...24] {
  _id,
  title,
  "slug": slug.current,
  summary,
  body,
  "byline": coalesce(author->name, byline),
  publishedAt,
  "updatedAt": coalesce(updatedAt, _updatedAt),
  category,
  "image": mainImage.asset->url,
  "sources": sources[]->{"title": title, "url": url},
  "verificationStatus": verification.status,
  "correction": select(correction.status == "published" => correction {notice, correctedAt})
}`;

export const WNI_LIST_QUERY = WNI_QUERY;

export async function getWniArticles(slug) {
  const { SANITY_PROJECT_ID, SANITY_DATASET, SANITY_API_VERSION, SANITY_API_READ_TOKEN } = process.env;
  if (!SANITY_PROJECT_ID || !SANITY_DATASET || !SANITY_API_VERSION || !SANITY_API_READ_TOKEN) {
    throw new Error("Sanity read configuration is missing");
  }

  const params = new URLSearchParams({ query: WNI_QUERY, perspective: "published", $slug: slug || "" });
  const response = await fetch(
    `https://${SANITY_PROJECT_ID}.api.sanity.io/v${SANITY_API_VERSION}/data/query/${encodeURIComponent(SANITY_DATASET)}?${params}`,
    {
      headers: { Authorization: `Bearer ${SANITY_API_READ_TOKEN}` },
      signal: AbortSignal.timeout(8000),
    },
  );
  if (!response.ok) throw new Error(`Sanity query failed with status ${response.status}`);

  const payload = await response.json();
  return Array.isArray(payload.result) ? payload.result : [];
}

export function plainText(value) {
  if (typeof value === "string") return value;
  if (!Array.isArray(value)) return "";
  return value
    .filter((block) => block && block._type === "block" && Array.isArray(block.children))
    .map((block) => block.children.map((child) => typeof child.text === "string" ? child.text : "").join(""))
    .filter(Boolean)
    .join("\n\n");
}
