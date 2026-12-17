import { getStories, CACHE_OK, CACHE_BRIEF, CACHE_NONE } from "./_news.js";
import { SITE_NAME } from "../src/siteConfig.js";
import { loadShell, renderDocument, requestOrigin, storyBodyHtml, escapeHtml } from "./_render.js";

function getSlug(req) {
  try {
    const url = new URL(req.url, "http://localhost");
    const fromQuery = url.searchParams.get("slug");
    if (fromQuery) return decodeURIComponent(fromQuery);
    const match = url.pathname.match(/\/article\/([^/?#]+)/);
    return match ? decodeURIComponent(match[1]) : "";
  } catch {
    return "";
  }
}

export default async function handler(req, res) {
  const slug = getSlug(req);
  const origin = requestOrigin(req);
  const shell = await loadShell(req);
  const { stories, groqSummariesUsed } = await getStories();
  const story = stories.find((item) => item.slug === slug);
  res.setHeader("Content-Type", "text/html; charset=utf-8");

  if (!story) {
    const html = renderDocument(shell, {
      title: "Story not found | " + SITE_NAME,
      description: "This story is no longer available.",
      canonical: origin + "/article/" + encodeURIComponent(slug),
      noindex: true,
      bodyHtml: '<main style="max-width:820px;margin:0 auto;padding:60px 16px;text-align:center;font-family:Roboto,Arial,sans-serif"><h1 style="font-size:28px">Story not found</h1><p>This story may have moved out of the latest headlines.</p><p><a href="/">Back to homepage</a></p></main>',
    });
    res.setHeader("Cache-Control", CACHE_NONE);
    res.statusCode = 404;
    return res.end(html);
  }

  const canonical = origin + "/article/" + story.slug;
  const isArticle = story.kind === "article" && story.body;
  const description = String(story.rewritten || story.title).slice(0, 300);
  // Real feed photo when there is one; otherwise the site banner (never a random stock photo).
  const image = /^https:\/\//.test(story.image || "") ? story.image : origin + "/masthead.webp";
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": isArticle ? "NewsArticle" : "Article",
    headline: story.title.slice(0, 110),
    description,
    image: [image],
    mainEntityOfPage: { "@type": "WebPage", "@id": canonical },
    author: { "@type": "Organization", name: SITE_NAME },
    publisher: { "@type": "Organization", name: SITE_NAME },
    isBasedOn: (story.sources || []).map((s) => s.url),
    ...(story.publishedAt ? { datePublished: story.publishedAt } : {}),
    ...(story.category ? { articleSection: story.category } : {}),
  };
  const html = renderDocument(shell, {
    title: story.title + " | " + SITE_NAME,
    description,
    canonical,
    type: "article",
    image,
    jsonLd,
    // Embed the current stories so the React app can render the story immediately on hydration (no loading state, no layout shift).
    bodyHtml: storyBodyHtml(story) + '<script type="application/json" id="initial-news">' + JSON.stringify(stories).replace(/</g, "\\u003c") + "</script>",
  });
  res.setHeader("Cache-Control", groqSummariesUsed > 0 ? CACHE_OK : CACHE_BRIEF);
  res.statusCode = 200;
  return res.end(html);
}
