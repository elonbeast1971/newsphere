import { getWniArticles } from "../_wni.js";

export default async function handler(req, res) {
  if (req.method && req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const slug = typeof req.query?.slug === "string" ? req.query.slug : undefined;
    const articles = await getWniArticles(slug);
    res.setHeader("Cache-Control", "public, max-age=60, s-maxage=300, stale-while-revalidate=600");
    return res.status(200).json(articles);
  } catch (error) {
    console.error("WNI public content unavailable:", error?.message || error);
    res.setHeader("Cache-Control", "no-store");
    return res.status(503).json({ error: "WNI Intelligence content is temporarily unavailable" });
  }
}
