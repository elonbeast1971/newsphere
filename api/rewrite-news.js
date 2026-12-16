const FEEDS = [
  "https://news.google.com/rss?hl=en-US&gl=US&ceid=US:en",
  "https://feeds.bbci.co.uk/news/world/rss.xml",
];
const NEWS_LIMIT = 4;
const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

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
      if (source) {
        const escapedSource = source.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        title = title.replace(new RegExp(`\\s*[-–—]\\s*${escapedSource}$`, "i"), "").trim();
      }

      const url = getTag(item, "link");
      if (!title || !url) return null;

      return {
        title,
        source: source || "News",
        url,
        description: getTag(item, "description").slice(0, 500),
      };
    })
    .filter(Boolean);
}

async function fetchFeed(url) {
  const response = await fetch(url, {
    headers: { Accept: "application/rss+xml, application/xml, text/xml" },
    signal: AbortSignal.timeout(7000),
  });
  if (!response.ok) throw new Error(`News feed returned ${response.status}`);
  return parseFeed(await response.text());
}

function normalize(value) {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

async function findRelatedReporting(article) {
  const url = new URL("https://news.google.com/rss/search");
  url.searchParams.set("q", `"${article.title}"`);
  url.searchParams.set("hl", "en-US");
  url.searchParams.set("gl", "US");
  url.searchParams.set("ceid", "US:en");

  try {
    const matches = await fetchFeed(url.toString());
    const normalizedTitle = normalize(article.title);
    return matches
      .filter((match) => normalize(match.title) !== normalizedTitle)
      .slice(0, 2)
      .map(({ title, source, description }) => ({ title, source, description }));
  } catch (error) {
    console.warn(`Related reporting unavailable for "${article.title}":`, error);
    return [];
  }
}

function sentenceCount(text) {
  if (typeof Intl.Segmenter === "function") {
    return [...new Intl.Segmenter("en", { granularity: "sentence" }).segment(text)].filter((part) =>
      part.segment.trim(),
    ).length;
  }
  return (text.match(/[.!?](?:\s|$)/g) || []).length;
}

function words(value) {
  return value.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
}

function repeatsSourcePhrase(summary, article) {
  const summaryWords = ` ${words(summary).join(" ")} `;
  const sources = [
    article.title,
    article.description,
    ...article.related.flatMap((item) => [item.title, item.description]),
  ];

  return sources.some((source) => {
    const sourceWords = words(source);
    for (let index = 0; index <= sourceWords.length - 8; index += 1) {
      const phrase = ` ${sourceWords.slice(index, index + 8).join(" ")} `;
      if (summaryWords.includes(phrase)) return true;
    }
    return false;
  });
}

async function generateSummaries(articles, apiKey, model) {
  const response = await fetch(GROQ_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.3,
      max_tokens: 1100,
      messages: [
        {
          role: "system",
          content:
            'Write original news summaries in your own words. Do not copy, quote, or closely paraphrase any supplied wording. Each summary must be 2–4 sentences, preferably 3, and must not repeat the headline. Use the related reporting as additional context when supplied. Only state facts supported by the supplied material; do not invent details. Return only valid JSON in the shape {"summaries":[{"id":"0","summary":"..."}]}.',
        },
        {
          role: "user",
          content: JSON.stringify(
            articles.map((article, index) => ({
              id: String(index),
              headline: article.title,
              publisher: article.source,
              feedDescription: article.description,
              relatedReporting: article.related,
            })),
          ),
        },
      ],
    }),
    signal: AbortSignal.timeout(20000),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error?.message || `Groq returned ${response.status}`);
  }

  const content = data.choices?.[0]?.message?.content;
  if (typeof content !== "string") throw new Error("Groq returned no summary content");

  const json = content.slice(content.indexOf("{"), content.lastIndexOf("}") + 1);
  const parsed = JSON.parse(json);
  if (!Array.isArray(parsed.summaries)) throw new Error("Groq returned an invalid summary list");

  const summaryById = new Map(parsed.summaries.map((item) => [String(item.id), item.summary]));
  const uniqueSummaries = new Set();
  return articles.map((article, index) => {
    const summary = summaryById.get(String(index))?.trim();
    if (!summary) throw new Error(`Groq omitted the summary for story ${index + 1}`);
    if (summaryCountInvalid(summary)) {
      throw new Error(
        `Groq returned a summary outside the 2–4 sentence limit for story ${index + 1}`,
      );
    }
    if (normalize(summary).includes(normalize(article.title))) {
      throw new Error(`Groq repeated the headline in the summary for story ${index + 1}`);
    }
    if (repeatsSourcePhrase(summary, article)) {
      throw new Error(`Groq copied source wording in the summary for story ${index + 1}`);
    }
    const normalizedSummary = normalize(summary);
    if (uniqueSummaries.has(normalizedSummary)) {
      throw new Error(`Groq repeated a summary for story ${index + 1}`);
    }
    uniqueSummaries.add(normalizedSummary);
    return { ...article, rewritten: summary, image: "" };
  });
}

function summaryCountInvalid(summary) {
  const count = sentenceCount(summary);
  return count < 2 || count > 4;
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");

  if (req.method && req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.GROQ_API_KEY;
  const model = process.env.GROQ_MODEL;
  if (!apiKey || !model) {
    res.setHeader("Cache-Control", "no-store");
    return res
      .status(503)
      .json({ error: "Set GROQ_API_KEY and GROQ_MODEL to an account-enabled model" });
  }

  try {
    const feedResults = await Promise.allSettled(FEEDS.map(fetchFeed));
    const stories = feedResults.flatMap((result) =>
      result.status === "fulfilled" ? result.value : [],
    );
    const uniqueStories = [
      ...new Map(stories.map((story) => [normalize(story.title), story])).values(),
    ].slice(0, NEWS_LIMIT);

    if (!uniqueStories.length) {
      const failure = feedResults.find((result) => result.status === "rejected");
      throw failure?.reason || new Error("No stories were returned by the news feeds");
    }

    const articles = await Promise.all(
      uniqueStories.map(async (article) => ({
        ...article,
        related: await findRelatedReporting(article),
      })),
    );
    const summarized = await generateSummaries(articles, apiKey, model);
    const responseArticles = summarized.map(({ title, source, url, image, rewritten }) => ({
      title,
      source,
      url,
      image,
      rewritten,
    }));

    res.setHeader("Cache-Control", "public, max-age=0, s-maxage=21600, stale-while-revalidate=300");
    return res.status(200).json(responseArticles);
  } catch (error) {
    console.error("Failed to refresh original news summaries:", error);
    res.setHeader("Cache-Control", "no-store");
    return res.status(502).json({ error: "Failed to fetch and summarize latest news" });
  }
}
