const FEEDS = [
  "https://news.google.com/rss?hl=en-US&gl=US&ceid=US:en",
  "https://feeds.bbci.co.uk/news/world/rss.xml",
];

function decodeXml(value) {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]*>/g, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(parseInt(code, 10)))
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function getTag(xml, name) {
  const match = xml.match(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)<\\/${name}>`, "i"));
  return match ? decodeXml(match[1]) : "";
}

function parseFeed(xml) {
  return [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)]
    .map(([, item]) => {
      const source = getTag(item, "source");
      let title = getTag(item, "title");
      if (source) title = title.replace(new RegExp(`\\s*[-–—]\\s*${source.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i"), "").trim();

      const url = getTag(item, "link");
      if (!title || !url) return null;

      return {
        title,
        source: source || "News",
        url,
        image: "",
        rewritten: getTag(item, "description").slice(0, 500),
      };
    })
    .filter(Boolean)
    .slice(0, 12);
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");

  try {
    let articles = [];
    let lastError;

    for (const feed of FEEDS) {
      try {
        const response = await fetch(feed, {
          headers: { Accept: "application/rss+xml, application/xml, text/xml" },
        });
        if (!response.ok) throw new Error(`News feed returned ${response.status}`);
        articles = parseFeed(await response.text());
        if (articles.length) break;
      } catch (error) {
        lastError = error;
      }
    }

    if (!articles.length) throw lastError || new Error("No news stories were available");
    return res.status(200).json(articles);
  } catch (error) {
    return res.status(502).json({ error: error.message || "Failed to load news" });
  }
}
