import { POLICY_PAGES } from "../src/siteConfig.js";
import { requestOrigin, escapeHtml } from "./_render.js";

export default async function handler(req, res) {
  const origin = requestOrigin(req);
  const urls = [
    { loc: origin + "/", priority: "1.0" },
    ...POLICY_PAGES.map((page) => ({ loc: origin + page.path, priority: "0.5" })),
  ];
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map((u) => "  <url><loc>" + escapeHtml(u.loc) + "</loc><priority>" + u.priority + "</priority></url>").join("\n") +
    "\n</urlset>\n";
  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.statusCode = 200;
  res.end(xml);
}
