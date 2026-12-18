import fs from "node:fs";
import path from "node:path";
import { SITE_NAME, SITE_URL } from "../src/siteConfig.js";
import { POLICIES } from "../src/policyContent.js";
import { SHELL_HTML } from "./_shell.js";

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function requestOrigin(req) {
  const host = req.headers?.["x-forwarded-host"] || req.headers?.host;
  if (!host) return SITE_URL;
  const proto = req.headers?.["x-forwarded-proto"] || (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return proto + "://" + host;
}

let shellCache = null;
export async function loadShell(req) {
  if (shellCache) return shellCache;
  if (SHELL_HTML && SHELL_HTML.includes('id="root"')) {
    shellCache = SHELL_HTML;
    return shellCache;
  }
  for (const candidate of ["dist/index.html", "index.html"]) {
    try {
      const html = fs.readFileSync(path.join(process.cwd(), candidate), "utf8");
      if (html.includes('id="root"') && html.includes("/assets/")) {
        shellCache = html;
        return html;
      }
    } catch {}
  }
  try {
    const response = await fetch(requestOrigin(req) + "/index.html", { signal: AbortSignal.timeout(5000) });
    if (response.ok) {
      const html = await response.text();
      if (html.includes('id="root"')) {
        shellCache = html;
        return html;
      }
    }
  } catch (error) {
    console.warn("Could not load index.html shell:", error?.message || error);
  }
  return '<!doctype html><html lang="en"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /><link rel="icon" href="/favicon.png" /><title>' + SITE_NAME + '</title></head><body><div id="root"></div></body></html>';
}

// Builds a full HTML document from the SPA shell with page-specific head tags and
// crawlable content inside #root (React replaces it when the app loads).
export function renderDocument(shell, { title, description, canonical, type = "website", image, jsonLd, bodyHtml, noindex = false }) {
  let html = shell;
  html = html.replace(/<title>[\s\S]*?<\/title>/i, "<title>" + escapeHtml(title) + "</title>");
  html = html.replace(/<meta\s+name="description"[^>]*>\s*/gi, "");
  html = html.replace(/<meta\s+name="robots"[^>]*>\s*/gi, "");
  html = html.replace(/<meta\s+property="og:[^"]*"[^>]*>\s*/gi, "");
  const head = [
    '<meta name="description" content="' + escapeHtml(description) + '" />',
    noindex ? '<meta name="robots" content="noindex" />' : '<meta name="robots" content="index, follow" />',
    '<link rel="canonical" href="' + escapeHtml(canonical) + '" />',
    '<meta property="og:site_name" content="' + escapeHtml(SITE_NAME) + '" />',
    '<meta property="og:type" content="' + escapeHtml(type) + '" />',
    '<meta property="og:title" content="' + escapeHtml(title) + '" />',
    '<meta property="og:description" content="' + escapeHtml(description) + '" />',
    '<meta property="og:url" content="' + escapeHtml(canonical) + '" />',
    image ? '<meta property="og:image" content="' + escapeHtml(image) + '" />' : "",
    '<meta name="twitter:card" content="' + (image ? "summary_large_image" : "summary") + '" />',
    jsonLd ? '<script type="application/ld+json">' + JSON.stringify(jsonLd).replace(/</g, "\\u003c") + "</script>" : "",
  ].filter(Boolean).join("\n    ");
  html = html.replace("</head>", "    " + head + "\n  </head>");
  html = html.replace('<div id="root"></div>', '<div id="root">' + bodyHtml + "</div>");
  return html;
}

const pageStyle = 'font-family:Roboto,Arial,sans-serif';

function headerHtml() {
  return '<header style="background:#1c1c1c;color:#fff;padding:16px 24px"><a href="/" style="color:#fff;font-weight:700;font-size:28px;text-decoration:none">' + escapeHtml(SITE_NAME.toUpperCase()) + "</a></header>";
}

function paragraphsHtml(text) {
  return String(text || "")
    .split(/\n\s*\n/)
    .filter(Boolean)
    .map((p) => '<p style="margin:0 0 16px;line-height:1.7">' + escapeHtml(p) + "</p>")
    .join("");
}

export function sourcesHtml(sources) {
  if (!sources || !sources.length) return "";
  return '<h2 style="font-size:20px;margin:28px 0 10px">Sources</h2><ul style="padding-left:20px;line-height:1.7">' +
    sources.map((s) => '<li><a href="' + escapeHtml(s.url) + '" rel="nofollow noopener noreferrer" target="_blank">' + escapeHtml(s.title) + "</a>" + (s.source ? " (" + escapeHtml(s.source) + ")" : "") + "</li>").join("") +
    "</ul>";
}

export function storyBodyHtml(story) {
  const brief = story.kind !== "article" || !story.body;
  const parts = [];
  parts.push('<article style="max-width:820px;margin:0 auto;padding:32px 16px;' + pageStyle + '">');
  parts.push('<p style="margin:0 0 8px"><a href="/" style="color:#1c1c1c">Home</a></p>');
  if (brief) parts.push('<p style="display:inline-block;background:#ffbf3f;color:#1c1c1c;font-weight:700;padding:2px 8px;margin:0 0 10px">Brief</p>');
  parts.push('<h1 style="font-size:30px;line-height:1.25;margin:0 0 10px">' + escapeHtml(story.title) + "</h1>");
  const published = story.publishedAt && !Number.isNaN(Date.parse(story.publishedAt))
    ? ' · <time datetime="' + escapeHtml(story.publishedAt) + '">' + escapeHtml(new Date(story.publishedAt).toUTCString().replace(/:\d\d GMT$/, " GMT")) + "</time>"
    : "";
  if (story.source || published) parts.push('<p style="color:#555;margin:0 0 18px">' + (story.source ? "Source: " + escapeHtml(story.source) : "") + published + "</p>");
  if (brief) {
    parts.push('<p style="margin:0 0 16px;line-height:1.7">' + escapeHtml(story.rewritten) + "</p>");
  } else {
    parts.push('<p style="font-size:18px;line-height:1.7;margin:0 0 20px"><strong>' + escapeHtml(story.rewritten) + "</strong></p>");
    parts.push('<h2 style="font-size:22px;margin:24px 0 10px">What happened</h2>' + paragraphsHtml(story.body.whatHappened));
    parts.push('<h2 style="font-size:22px;margin:24px 0 10px">Why it matters</h2>' + paragraphsHtml(story.body.whyItMatters));
    parts.push('<p style="color:#555;font-size:14px">AI-assisted write-up based on the linked reporting. See our <a href="/editorial-policy">Editorial Policy</a>.</p>');
  }
  parts.push(sourcesHtml(story.sources && story.sources.length ? story.sources : [{ title: story.title, source: story.source, url: story.url }]));
  parts.push("</article>");
  return headerHtml() + parts.join("");
}

export function policyBodyHtml(pathname) {
  const policy = POLICIES[pathname];
  if (!policy) return "";
  return headerHtml() + '<main style="max-width:820px;margin:0 auto;padding:32px 16px;' + pageStyle + '"><h1 style="font-size:30px;margin:0 0 18px">' + escapeHtml(policy.title) + "</h1>" +
    policy.sections.map((section) => '<section><h2 style="font-size:22px;margin:22px 0 8px">' + escapeHtml(section.heading) + "</h2>" + section.paragraphs.map((p) => '<p style="margin:0 0 14px;line-height:1.7">' + escapeHtml(p) + "</p>").join("") + "</section>").join("") +
    "</main>";
}
