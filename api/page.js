import { SITE_NAME } from "../src/siteConfig.js";
import { POLICIES } from "../src/policyContent.js";
import { loadShell, renderDocument, requestOrigin, policyBodyHtml } from "./_render.js";

function getPath(req) {
  try {
    const url = new URL(req.url, "http://localhost");
    let p = url.searchParams.get("path") || url.pathname;
    p = "/" + p.replace(/^\/+|\/+$/g, "");
    return p;
  } catch {
    return "/";
  }
}

export default async function handler(req, res) {
  const pathname = getPath(req);
  const policy = POLICIES[pathname];
  const origin = requestOrigin(req);
  const shell = await loadShell(req);
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  if (!policy) {
    res.statusCode = 404;
    res.setHeader("Cache-Control", "no-store");
    return res.end(renderDocument(shell, {
      title: "Page not found | " + SITE_NAME,
      description: "Page not found",
      canonical: origin + pathname,
      noindex: true,
      bodyHtml: '<main style="padding:60px 16px;text-align:center"><h1>Page not found</h1><p><a href="/">Back to homepage</a></p></main>',
    }));
  }
  res.setHeader("Cache-Control", "public, max-age=0, s-maxage=86400");
  res.statusCode = 200;
  return res.end(renderDocument(shell, {
    title: policy.title + " | " + SITE_NAME,
    description: policy.description,
    canonical: origin + pathname,
    bodyHtml: policyBodyHtml(pathname),
  }));
}
