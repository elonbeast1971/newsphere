import { getStories, CACHE_OK, CACHE_BRIEF, CACHE_NONE } from "./_news.js";

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");

  if (req.method && req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { stories, groqSummariesUsed } = await getStories();
  // Empty results are never cached. Full Groq summaries are cached for hours; responses that are only
  // fallback briefs are cached briefly so the CDN still serves them fast while Groq is retried soon.
  res.setHeader("Cache-Control", stories.length === 0 ? CACHE_NONE : groqSummariesUsed > 0 ? CACHE_OK : CACHE_BRIEF);
  return res.status(200).json(stories);
}
