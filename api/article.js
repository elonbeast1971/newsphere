import { SITE_NAME } from "../src/siteConfig.js";
import { loadShell, renderDocument, requestOrigin } from "./_render.js";

export default async function handler(req, res) {
  const shell = await loadShell(req);
  const html = renderDocument(shell, {
    title: "Stories temporarily unavailable | " + SITE_NAME,
    description: "Stories are temporarily unavailable.",
    canonical: requestOrigin(req) + "/",
    noindex: true,
    bodyHtml: '<main style="max-width:820px;margin:0 auto;padding:60px 16px;text-align:center;font-family:Roboto,Arial,sans-serif"><h1>Stories temporarily unavailable</h1><p>Please try again later.</p><p><a href="/">Back to homepage</a></p></main>',
  });
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.statusCode = 503;
  return res.end(html);
}
