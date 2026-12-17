import { getStories } from "./_news.js";
import { POLICY_PAGES } from "../src/siteConfig.js";
import { requestOrigin, escapeHtml } from "./_render.js";

export default async function handler(req, res) {
  const origin = requestOrigin(req);
  const { stories, groqSummariesUsed } = await getStories();
  const urls = [
    { loc: origin + "/", priority: "1.0" },
    ...POLICY_PAGES.map((page) => ({ loc: origin + page.path, priority: "0.5" })),
    ...stories.map((story) => ({ loc: origin + "/article/" + story.slug, priority: story.kind === "article" ? "0.8" : "0.4" })),
  ];
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map((u) => "  <url><loc>" + escapeHtml(u.loc) + "</loc><priority>" + u.priority + "</priority></url>").join("\n") +
    "\n</urlset>\n";
  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader("Cache-Control", stories.length && groqSummariesUsed > 0 ? "public, max-age=0, s-maxage=21600" : "no-store");
  res.statusCode = 200;
  res.end(xml);
}
