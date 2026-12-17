// Shared news pipeline: feeds -> Groq summaries and long-form bodies -> story objects.
// Used by /api/rewrite-news (JSON for the homepage), /api/article (server-rendered article pages),
// and /api/sitemap.

const FEEDS = [
  "https://news.google.com/rss?hl=en-US&gl=US&ceid=US:en",
  "https://feeds.bbci.co.uk/news/world/rss.xml",
];
const NEWS_LIMIT = 4;
const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_ATTEMPTS = 2;
const GROQ_ATTEMPT_TIMEOUT_MS = 30000;
const GROQ_TOTAL_BUDGET_MS = 42000;
const GROQ_MAX_RETRY_DELAY_MS = 3000;
// Long bodies for 4 stories are roughly 2,000-2,600 output tokens; cap output to bound TPM use.
const GROQ_MAX_TOKENS = 3800;
export const CACHE_OK = "public, max-age=0, s-maxage=21600, stale-while-revalidate=300";
export const CACHE_NONE = "no-store";
// Brief-only results: short CDN cache so visitors still get a fast cached response, but Groq is retried within minutes.
export const CACHE_BRIEF = "public, max-age=0, s-maxage=300, stale-while-revalidate=600";
const BODY_MIN_WORDS = 150;
const BODY_MAX_WORDS = 420;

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
export function cleanText(value) {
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

export function normalize(value) {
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
      .slice(0, 3)
      .map(({ title, source, description, url }) => ({ title, source, description, url }));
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

const STOPWORDS = new Set(
  "a an the and or but if of to in on at by for with from as is are was were be been being it its this that these those he she they we you i his her their our your not no so than then there here into over after before about up out has have had do does did will would can could should may might also more most other such only own same too very just".split(" "),
);

function sourceTexts(article) {
  return [
    article.title,
    cleanText(article.description),
    ...(article.related || []).flatMap((item) => [item.title, cleanText(item.description)]),
  ].filter(Boolean);
}

function ngrams(list, n) {
  const out = [];
  for (let i = 0; i + n <= list.length; i += 1) out.push(list.slice(i, i + n).join(" "));
  return out;
}

// Originality check for AI text against the source title, description and related snippets.
// Fails when any run of 8+ consecutive words matches a source, when too many 4-word sequences
// are copied, or when the share of distinctive words taken from the sources is very high.
export function copiesSource(text, article) {
  const textWords = words(text || "");
  if (!textWords.length) return false;
  const sources = sourceTexts(article || {}).map((source) => words(source));

  const padded = " " + textWords.join(" ") + " ";
  for (const sourceWords of sources) {
    for (let i = 0; i + 8 <= sourceWords.length; i += 1) {
      if (padded.includes(" " + sourceWords.slice(i, i + 8).join(" ") + " ")) return true;
    }
  }

  const textFour = ngrams(textWords, 4);
  if (textFour.length >= 6) {
    const sourceFour = new Set(sources.flatMap((sourceWords) => ngrams(sourceWords, 4)));
    const copied = textFour.filter((gram) => sourceFour.has(gram)).length;
    if (copied / textFour.length > 0.3) return true;
  }

  const contentWords = [...new Set(textWords.filter((word) => word.length > 2 && !STOPWORDS.has(word)))];
  if (contentWords.length >= 12) {
    const sourceSet = new Set(sources.flat());
    const shared = contentWords.filter((word) => sourceSet.has(word)).length;
    if (shared / contentWords.length > 0.85) return true;
  }
  return false;
}

function repeatsSourcePhrase(summary, article) {
  return copiesSource(summary, article);
}

// Parses "7.66s", "2m59.56s", "1h2m3s", "120ms", plain seconds, or an HTTP date. Returns ms or null.
export function parseDelay(value) {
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


// Briefs never reuse the feed description; they use a short neutral line built from the headline.
export function fallbackSummary(article) {
  const title = cleanText(article.title).replace(/[.!?]+$/, "");
  return "Brief: " + title + ". This is a short brief, not a full article; follow the source link for the original reporting.";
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

function stripFences(content) {
  return String(content || "")
    .replace(/^\s*```(?:json)?\s*/i, "")
    .replace(/\s*```\s*$/i, "")
    .trim();
}

function fieldValue(object, key) {
  const match = object.match(new RegExp(`"${key}"\\s*:\\s*("(?:\\\\.|[^"\\\\])*")`));
  return match ? parseQuotedValue(match[1]) : "";
}

// Paragraph-aware cleaning: keeps paragraph breaks, strips any HTML.
function cleanParagraphs(value) {
  if (Array.isArray(value)) value = value.filter((v) => typeof v === "string").join("\n\n");
  if (typeof value !== "string") return "";
  return value
    .split(/\n\s*\n/)
    .map((part) => cleanText(part.replace(/^#+\s*/, "").replace(/\*\*/g, "")))
    .filter(Boolean)
    .join("\n\n");
}

function normalizeStory(item, index, articles) {
  if (!item || typeof item !== "object") return null;
  const summary = typeof item.summary === "string" ? cleanText(item.summary) : "";
  if (!summary) return null;
  const title =
    typeof item.title === "string" && item.title.trim() ? item.title : articles[index]?.title || "";
  return {
    title,
    summary,
    whatHappened: cleanParagraphs(item.whatHappened ?? item.what_happened),
    whyItMatters: cleanParagraphs(item.whyItMatters ?? item.why_it_matters),
  };
}

// Recovers complete flat story objects from truncated or malformed JSON.
export function recoverStories(content, articles) {
  const recovered = [];
  const objectPattern = /\{[^{}]*\}/g;
  for (const [objectIndex, objectMatch] of [...content.matchAll(objectPattern)].entries()) {
    const object = objectMatch[0];
    const summary = fieldValue(object, "summary");
    if (!summary || !summary.trim()) continue;
    const title = fieldValue(object, "title") || articles[objectIndex]?.title || "";
    recovered.push({
      title,
      summary: summary.trim(),
      whatHappened: cleanParagraphs(fieldValue(object, "whatHappened")),
      whyItMatters: cleanParagraphs(fieldValue(object, "whyItMatters")),
    });
  }
  return recovered;
}

// Parses the Groq response: {"stories":[{"title","summary","whatHappened","whyItMatters"}]}.
// Also accepts the older {"summaries":[...]} key. Never throws.
export function parseStories(content, articles = []) {
  if (typeof content !== "string" || !content.trim()) return [];
  const json = extractJsonObject(stripFences(content));
  try {
    const parsed = JSON.parse(json);
    const list = Array.isArray(parsed?.stories)
      ? parsed.stories
      : Array.isArray(parsed?.summaries)
        ? parsed.summaries
        : Array.isArray(parsed)
          ? parsed
          : null;
    if (!list) throw new Error("Groq returned an invalid story list");
    return list.map((item, index) => normalizeStory(item, index, articles)).filter(Boolean);
  } catch (error) {
    console.warn(
      "Could not parse Groq story JSON; recovering complete entries where possible:",
      error?.message || error,
    );
    return recoverStories(json, articles);
  }
}

function wordCount(text) {
  return (String(text || "").match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []).length;
}

function promptStories(articles) {
  return JSON.stringify(
    articles.map((article) => ({
      title: article.title,
      source: article.source,
      originalArticleText: cleanText(article.description).slice(0, 400),
      relatedReporting: (article.related || []).map((item) => ({
        title: item.title,
        source: item.source,
        description: cleanText(item.description).slice(0, 250),
      })),
    })),
  );
}

async function requestStories(articles, apiKey, model, timeoutMs) {
  const response = await fetch(GROQ_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.3,
      max_tokens: GROQ_MAX_TOKENS,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            'You are a careful news editor. Return ONLY valid JSON, with no markdown, in exactly this shape: {"stories":[{"title":"exact original title","summary":"2-4 sentences","whatHappened":"paragraphs separated by \\n\\n","whyItMatters":"paragraphs separated by \\n\\n"}]}. Include one object per supplied story and keep each title exactly unchanged. "summary" is 2-4 sentences for homepage cards. "whatHappened" and "whyItMatters" together form an original explainer of about 200-350 words: "whatHappened" reports the known facts in your own words; "whyItMatters" gives analysis with a clear editorial angle, explaining context, stakes, and what to watch next, framed as analysis rather than new facts. Stay strictly grounded in the supplied material: never invent facts, figures, quotes, names, or events, and do not speculate about specifics that are not supplied. If the supplied material is thin, add general background context and clearly analytical framing instead of invented details. Write in your own words; do not copy, quote, or closely paraphrase the supplied wording, and do not repeat the headline as a sentence.',
        },
        {
          role: "user",
          content: `Return ONLY a valid JSON object with one entry for every story:
{"stories":[{"title":"the exact original title","summary":"2-4 sentences","whatHappened":"...","whyItMatters":"..."}]}

Stories:
${promptStories(articles)}`,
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
  if (typeof content !== "string") throw new Error("Groq returned no story content");

  return parseStories(content, articles);
}

function usableSummary(article, proposed) {
  const summary = trimSummary(cleanText(proposed || ""));
  const count = sentenceCount(summary);
  if (count < 2 || normalize(summary).includes(normalize(article.title))) return "";
  if (repeatsSourcePhrase(summary, article)) return "";
  return summary;
}

function trimBodySection(text, maxWords) {
  const kept = [];
  let count = 0;
  for (const paragraph of text.split("\n\n")) {
    const out = [];
    for (const sentence of splitSentences(paragraph)) {
      const n = wordCount(sentence);
      if (count + n > maxWords && (kept.length || out.length)) {
        if (out.length) kept.push(out.join(" "));
        return kept.join("\n\n");
      }
      out.push(sentence);
      count += n;
    }
    if (out.length) kept.push(out.join(" "));
  }
  return kept.join("\n\n");
}

// Returns { whatHappened, whyItMatters, words } or null if the body is unusable.
export function usableBody(article, item) {
  if (!item) return null;
  let whatHappened = cleanParagraphs(item.whatHappened);
  let whyItMatters = cleanParagraphs(item.whyItMatters);
  if (!whatHappened || !whyItMatters) return null;
  let total = wordCount(whatHappened) + wordCount(whyItMatters);
  if (total < BODY_MIN_WORDS) return null;
  if (total > BODY_MAX_WORDS) {
    const whyBudget = Math.max(60, BODY_MAX_WORDS - wordCount(whatHappened));
    whyItMatters = trimBodySection(whyItMatters, whyBudget);
    if (wordCount(whatHappened) > BODY_MAX_WORDS - 60) {
      whatHappened = trimBodySection(whatHappened, BODY_MAX_WORDS - 60);
    }
    total = wordCount(whatHappened) + wordCount(whyItMatters);
  }
  const combined = `${whatHappened} ${whyItMatters}`;
  if (repeatsSourcePhrase(combined, article)) return null;
  if (sentenceCount(whatHappened) < 2 || sentenceCount(whyItMatters) < 2) return null;
  return { whatHappened, whyItMatters, words: total };
}

export function slugify(title, url) {
  const base = normalize(title).replace(/\s+/g, "-").slice(0, 80).replace(/-+$/, "");
  let hash = 2166136261;
  for (const char of String(url || title)) {
    hash ^= char.codePointAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return `${base || "story"}-${(hash >>> 0).toString(36)}`;
}

function sourcesFor(article) {
  const seen = new Set();
  const list = [];
  const add = (title, source, url) => {
    if (!url || !/^https?:\/\//i.test(url) || seen.has(url)) return;
    seen.add(url);
    list.push({ title: cleanText(title) || url, source: cleanText(source) || "", url });
  };
  add(article.title, article.source, article.url);
  for (const item of article.related || []) add(item.title, item.source, item.url);
  return list;
}

async function generateStories(articles, apiKey, model) {
  let stories = [];
  const deadline = Date.now() + GROQ_TOTAL_BUDGET_MS;

  if (apiKey && model) {
    for (let attempt = 0; attempt < GROQ_ATTEMPTS; attempt += 1) {
      const remaining = deadline - Date.now();
      if (remaining < 1000) break;
      try {
        stories = await requestStories(articles, apiKey, model, Math.min(GROQ_ATTEMPT_TIMEOUT_MS, remaining));
        if (!stories.length) throw new Error("Groq returned no usable stories");
        const copied = stories.filter((item, index) => {
          const article =
            articles.find((candidate) => normalize(candidate.title) === normalize(item.title)) ||
            (stories.length === articles.length ? articles[index] : null);
          if (!article) return false;
          const body = [item.whatHappened, item.whyItMatters].filter(Boolean).join(" ");
          return copiesSource(item.summary, article) || (body && copiesSource(body, article));
        });
        if (!copied.length || attempt === GROQ_ATTEMPTS - 1) break;
        console.warn("Groq text copied source wording for " + copied.length + " story(ies); retrying once");
      } catch (error) {
        console.error(`Groq story attempt ${attempt + 1} failed:`, error);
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
    console.warn("GROQ_API_KEY or GROQ_MODEL is missing; returning briefs from feed text");
  }

  const byTitle = new Map(stories.map((item) => [normalize(item.title), item]));
  // If the model altered a title, fall back to position when it returned one entry per story.
  const byIndex = stories.length === articles.length ? stories : null;
  const usedSummaries = new Set();
  let groqSummariesUsed = 0;
  let bodiesUsed = 0;

  const result = articles.map((article) => {
    const item = byTitle.get(normalize(article.title)) || (byIndex ? byIndex[articles.indexOf(article)] : null);
    let summary = usableSummary(article, item?.summary || "");
    let aiSummary = Boolean(summary);
    if (summary && usedSummaries.has(normalize(summary))) {
      summary = "";
      aiSummary = false;
    }
    if (!summary) summary = fallbackSummary(article);
    summary = cleanText(summary) || cleanText(article.title);
    usedSummaries.add(normalize(summary));
    if (aiSummary) groqSummariesUsed += 1;

    const body = aiSummary ? usableBody(article, item) : null;
    if (body) bodiesUsed += 1;

    return {
      title: cleanText(article.title),
      source: cleanText(article.source),
      url: article.url,
      image: "",
      rewritten: summary,
      slug: slugify(article.title, article.url),
      kind: body ? "article" : "brief",
      body: body ? { whatHappened: body.whatHappened, whyItMatters: body.whyItMatters } : null,
      sources: sourcesFor(article),
    };
  });

  return { stories: result, groqSummariesUsed, bodiesUsed };
}

async function buildFresh() {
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
  return generateStories(articles, process.env.GROQ_API_KEY, process.env.GROQ_MODEL);
}

// Per-instance memory cache so article pages and the sitemap reuse a recent result
// instead of spending more Groq tokens. CDN caching (s-maxage) handles other instances.
let memo = null;
const MEMO_TTL_MS = 10 * 60 * 1000;

export async function getStories() {
  if (memo && Date.now() - memo.at < MEMO_TTL_MS && memo.value.groqSummariesUsed > 0) {
    return memo.value;
  }
  try {
    const value = await buildFresh();
    memo = { at: Date.now(), value };
    return value;
  } catch (error) {
    console.error("Failed to refresh news stories:", error);
    return { stories: [], groqSummariesUsed: 0, bodiesUsed: 0, failed: true };
  }
}
