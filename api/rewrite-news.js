import { getStories, CACHE_OK, CACHE_NONE } from "./_news.js";

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");

  if (req.method && req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { stories, groqSummariesUsed } = await getStories();
  // Don't cache empty results or results where Groq produced nothing and every story is a fallback brief.
  const cacheable = stories.length > 0 && groqSummariesUsed > 0;
  res.setHeader("Cache-Control", cacheable ? CACHE_OK : CACHE_NONE);
  return res.status(200).json(stories);
}
