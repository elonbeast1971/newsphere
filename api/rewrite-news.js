const FEEDS = [
  "https://news.google.com/rss?hl=en-US&gl=US&ceid=US:en",
  "https://feeds.bbci.co.uk/news/world/rss.xml",
];
const NEWS_LIMIT = 4;
const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_ATTEMPTS = 2;
const GROQ_ATTEMPT_TIMEOUT_MS = 12000;
const GROQ_TOTAL_BUDGET_MS = 25000;
const GROQ_MAX_RETRY_DELAY_MS = 3000;
const CACHE_OK = "public, max-age=0, s-maxage=21600, stale-while-revalidate=300";
const CACHE_NONE = "no-store";

const NAMED_ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "\u2013",
  mdash: "\u2014",
  lsquo: "\u2018",
  rsquo: "\u2019",
  ldquo: "\u201c",
  rdquo: "\u201d",
  hellip: "\u2026",
};

function decodeEntities(value) {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => safeCodePoint(parseInt(code, 16)))
    .replace(/&#(\d+);/g, (_, code) => safeCodePoint(parseInt(code, 10)))
    .replace(/&([a-z]+);/gi, (match, name) => NAMED_ENTITIES[name.toLowerCase()] ?? match);
}

function safeCodePoint(code) {
  try {
    return String.fromCodePoint(code);
  } catch {
    return " ";
  }
}

// Turns possibly entity-encoded HTML into plain text. Never leaves tags behind.
function cleanText(value) {
  let text = typeof value === "string" ? value : "";
  for (let pass = 0; pass < 3; pass += 1) {
    const next = decodeEntities(text)
      .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
      .replace(/<[^>]*>/g, " ");
    if (next === text) break;
    text = next;
  }
  return text
    .replace(/<[^>]*>?/g, " ")
    .replace(/[<>]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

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
  return splitSentences(text).length;
}

function splitSentences(text) {
  return (text.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [])
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

function trimSummary(summary) {
  return splitSentences(summary).slice(0, 4).join(" ");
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

function extractJsonObject(content) {
  const firstBrace = content.indexOf("{");
  const lastBrace = content.lastIndexOf("}");
  return firstBrace >= 0 && lastBrace > firstBrace
    ? content.slice(firstBrace, lastBrace + 1)
    : content;
}

function parseQuotedValue(value) {
  try {
    return JSON.parse(value);
  } catch {
    return value
      .slice(1, -1)
      .replace(/\\(["\\/bfnrt])/g, "$1")
      .replace(/\\u([0-9a-f]{4})/gi, (_, code) => String.fromCharCode(parseInt(code, 16)));
  }
}

function recoverSummaries(content, articles) {
  const recovered = [];
  const objectPattern = /\{[^{}]*\}/g;
  for (const [objectIndex, objectMatch] of [...content.matchAll(objectPattern)].entries()) {
    const object = objectMatch[0];
    const titleMatch = object.match(/"title"\s*:\s*("(?:\\.|[^"\\])*")/);
    const summaryMatch = object.match(/"summary"\s*:\s*("(?:\\.|[^"\\])*")/);
    if (!summaryMatch) continue;

    let title = titleMatch ? parseQuotedValue(titleMatch[1]) : "";
    const summary = parseQuotedValue(summaryMatch[1]);
    if (!title && articles[objectIndex]) title = articles[objectIndex].title;
    if (typeof title === "string" && typeof summary === "string" && summary.trim()) {
      recovered.push({ title, summary: summary.trim() });
    }
  }
  return recovered;
}

function parseSummaries(content, articles) {
  const json = extractJsonObject(content.replace(/^```(?:json)?\s*|\s*```$/gi, "").trim());
  try {
    const parsed = JSON.parse(json);
    if (!Array.isArray(parsed.summaries)) throw new Error("Groq returned an invalid summary list");
    return parsed.summaries
      .filter((item) => typeof item?.summary === "string" && item.summary.trim())
      .map((item, index) => ({
        title: typeof item.title === "string" ? item.title : articles[index]?.title || "",
        summary: item.summary.trim(),
      }));
  } catch (error) {
    console.warn(
      "Could not parse Groq summary JSON; recovering complete entries where possible:",
      error,
    );
    return recoverSummaries(json, articles);
  }
}

async function requestSummaries(articles, apiKey, model, timeoutMs = GROQ_ATTEMPT_TIMEOUT_MS) {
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
            'Return ONLY valid JSON, with no markdown or extra text, in exactly this shape: {"summaries":[{"title":"...","summary":"2-4 short sentences max"}]}. Include one object for each supplied story, preserving each title exactly. Write a concise, original summary in your own words; do not quote, copy, or closely paraphrase the source. Add one relevant contextual detail supported by the related reporting. Never invent facts.',
        },
        {
          role: "user",
          content: `Return ONLY a valid JSON object in exactly this shape, with one summary object for every story and no additional keys or prose:
{"summaries":[{"title":"the exact original title","summary":"2-4 short sentences max"}]}

Keep every title exactly unchanged. Summaries must be original, based on the supplied story, and include relevant context from related reporting where available. Do not copy article text. If related context is absent, do not invent context.

Stories:
${JSON.stringify(
  articles.map((article) => ({
    title: article.title,
    source: article.source,
    originalArticleText: article.description,
    relatedReporting: article.related,
  })),
)}`,
        },
      ],
    }),
    signal: AbortSignal.timeout(Math.max(1, Math.round(timeoutMs))),
  });

  let data = null;
  try {
    data = await response.json();
  } catch (error) {
    if (response.ok) throw new Error("Groq returned a non-JSON response");
  }
  if (!response.ok) {
    const error = new Error(data?.error?.message || `Groq returned ${response.status}`);
    error.status = response.status;
    error.retryDelayMs = retryDelayFromHeaders(response.headers);
    throw error;
  }

  const content = data.choices?.[0]?.message?.content;
  if (typeof content !== "string") throw new Error("Groq returned no summary content");

  return parseSummaries(content, articles);
}

function usableSummary(article, proposed) {
  const summary = trimSummary(proposed || "");
  const count = sentenceCount(summary);
  if (count < 2 || normalize(summary).includes(normalize(article.title))) return "";
  if (repeatsSourcePhrase(summary, article)) return "";
  return summary;
}

// Parses "7.66s", "2m59.56s", "1h2m3s", "120ms", plain seconds, or an HTTP date. Returns ms or null.
function parseDelay(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  const text = value.trim();
  if (/^\d+(\.\d+)?$/.test(text)) return Number(text) * 1000;
  if (/^\d+(\.\d+)?ms$/.test(text)) return Number(text.slice(0, -2));
  const duration = text.match(/^(?:(\d+(?:\.\d+)?)h)?(?:(\d+(?:\.\d+)?)m(?!s))?(?:(\d+(?:\.\d+)?)s)?$/i);
  if (duration && (duration[1] || duration[2] || duration[3])) {
    return (
      (Number(duration[1] || 0) * 3600 + Number(duration[2] || 0) * 60 + Number(duration[3] || 0)) *
      1000
    );
  }
  const date = Date.parse(text);
  if (!Number.isNaN(date)) return Math.max(0, date - Date.now());
  return null;
}

function retryDelayFromHeaders(headers) {
  for (const name of [
    "retry-after",
    "x-ratelimit-reset-tokens",
    "x-ratelimit-reset-requests",
    "x-ratelimit-reset",
  ]) {
    const ms = parseDelay(headers?.get?.(name));
    if (ms !== null) return ms;
  }
  return null;
}

function fallbackSummary(article) {
  const title = cleanText(article.title);
  // Google News descriptions are HTML headline lists (often cut mid-word at 500 chars), so use the title.
  if (/<|&#?\w+;/.test(article.description || "")) return title;
  const description = cleanText(article.description);
  if (!description) return title;
  const normalizedDescription = normalize(description);
  const normalizedTitle = normalize(title);
  // Google News descriptions are just lists of linked headlines, usually starting with this one.
  if (
    normalizedTitle &&
    (normalizedDescription === normalizedTitle || normalizedDescription.includes(normalizedTitle))
  ) {
    return title;
  }
  return description;
}

async function generateSummaries(articles, apiKey, model) {
  let summaries = [];
  const deadline = Date.now() + GROQ_TOTAL_BUDGET_MS;

  if (apiKey && model) {
    for (let attempt = 0; attempt < GROQ_ATTEMPTS; attempt += 1) {
      const remaining = deadline - Date.now();
      if (remaining < 1000) break;
      try {
        summaries = await requestSummaries(
          articles,
          apiKey,
          model,
          Math.min(GROQ_ATTEMPT_TIMEOUT_MS, remaining),
        );
        if (summaries.length) break;
        throw new Error("Groq returned no usable summaries");
      } catch (error) {
        console.error(`Groq summary attempt ${attempt + 1} failed:`, error);
        if (attempt < GROQ_ATTEMPTS - 1) {
          const suggested = error?.retryDelayMs;
          const backoff =
            typeof suggested === "number" ? suggested : 500 * 2 ** attempt + Math.random() * 250;
          const delay = Math.min(GROQ_MAX_RETRY_DELAY_MS, Math.max(0, backoff));
          if (deadline - Date.now() - delay < 1000) break;
          await new Promise((resolve) => setTimeout(resolve, delay));
        }
      }
    }
  } else {
    console.warn(
      "GROQ_API_KEY or GROQ_MODEL is missing; returning original article text as summaries",
    );
  }

  const summaryByTitle = new Map(summaries.map((item) => [normalize(item.title), item.summary]));
  const usedSummaries = new Set();

  let groqSummariesUsed = 0;
  const result = articles.map((article) => {
    const candidate = cleanText(summaryByTitle.get(normalize(article.title)) || "");
    let summary = usableSummary(article, candidate);
    if (summary && !usedSummaries.has(normalize(summary))) {
      groqSummariesUsed += 1;
    } else {
      summary = fallbackSummary(article);
    }
    summary = cleanText(summary) || cleanText(article.title);
    usedSummaries.add(normalize(summary));
    return { ...article, rewritten: summary, image: "" };
  });
  return { articles: result, groqSummariesUsed };
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");

  if (req.method && req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.GROQ_API_KEY;
  const model = process.env.GROQ_MODEL;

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
    const { articles: summarized, groqSummariesUsed } = await generateSummaries(
      articles,
      apiKey,
      model,
    );
    const responseArticles = summarized.map(({ title, source, url, image, rewritten }) => ({
      title,
      source,
      url,
      image,
      rewritten,
    }));

    // Don't cache empty results or results where Groq produced nothing and every story is a fallback.
    const cacheable = responseArticles.length > 0 && groqSummariesUsed > 0;
    res.setHeader("Cache-Control", cacheable ? CACHE_OK : CACHE_NONE);
    return res.status(200).json(responseArticles);
  } catch (error) {
    console.error("Failed to refresh original news summaries:", error);
    res.setHeader("Cache-Control", CACHE_NONE);
    return res.status(200).json([]);
  }
}
