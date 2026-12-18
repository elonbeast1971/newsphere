// Shared news pipeline: feeds -> Groq summaries and long-form bodies -> story objects.
// Used by /api/rewrite-news (JSON for the homepage), /api/article (server-rendered article pages),
// and /api/sitemap.

// Topic feeds for every CATEGORIES menu entry ("Stories" on the site means all stories).
// Each category merges two outlets so one slow or failing feed never empties a section.
export const CATEGORY_FEEDS = [
  { category: "News", feeds: [
    { url: "https://feeds.npr.org/1001/rss.xml", source: "NPR" },
    { url: "https://news.google.com/rss?hl=en-US&gl=US&ceid=US:en", source: "Google News" },
  ] },
  { category: "World", feeds: [
    { url: "https://feeds.bbci.co.uk/news/world/rss.xml", source: "BBC News" },
    { url: "https://feeds.npr.org/1004/rss.xml", source: "NPR" },
  ] },
  { category: "Business", feeds: [
    { url: "https://feeds.bbci.co.uk/news/business/rss.xml", source: "BBC News" },
    { url: "https://feeds.npr.org/1006/rss.xml", source: "NPR" },
  ] },
  { category: "Science", feeds: [
    { url: "https://feeds.bbci.co.uk/news/science_and_environment/rss.xml", source: "BBC News" },
    { url: "https://feeds.npr.org/1007/rss.xml", source: "NPR" },
  ] },
  { category: "Health", feeds: [
    { url: "https://feeds.bbci.co.uk/news/health/rss.xml", source: "BBC News" },
    { url: "https://feeds.npr.org/1128/rss.xml", source: "NPR" },
  ] },
  { category: "Sport", feeds: [
    { url: "https://feeds.bbci.co.uk/sport/rss.xml", source: "BBC Sport" },
    { url: "https://www.espn.com/espn/rss/news", source: "ESPN" },
  ] },
];
export const CATEGORIES = CATEGORY_FEEDS.map((group) => group.category);
const PER_CATEGORY = 4;
const FEED_TIMEOUT_MS = 5000;
const RELATED_TIMEOUT_MS = 4000;
const RELATED_CONCURRENCY = 8;
// Groq's on-demand tier allows about 8,000 tokens per minute, so a refresh makes two sequential calls:
// full explainers for the top stories, then short original summaries for the rest. If a call is
// rate-limited or fails, only its own stories fall back to briefs.
const GROQ_FULL_STORIES = 4;
const GROQ_SUMMARY_BATCH = 20;
const GROQ_SUMMARY_MAX_TOKENS = 1600;
const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_ATTEMPTS = 2;
const GROQ_ATTEMPT_TIMEOUT_MS = 30000;
const GROQ_TOTAL_BUDGET_MS = 42000;
// Waiting out Groq's retry-after (often 2-25s) is cheaper than giving up; the overall budget still applies.
const GROQ_MAX_RETRY_DELAY_MS = 25000;
// Long bodies for a 4-story batch are roughly 2,000-2,600 output tokens; cap output to bound TPM use.
const GROQ_MAX_TOKENS = 3800;
// Long stale-while-revalidate: after the 6h window the CDN keeps serving the cached copy instantly
// while one background request rebuilds it, so visitors never wait on feeds + Groq.
export const CACHE_OK = "public, max-age=0, s-maxage=21600, stale-while-revalidate=86400";
export const CACHE_NONE = "no-store";
// Brief-only results: short CDN cache so visitors still get a fast cached response, but Groq is retried within minutes.
export const CACHE_BRIEF = "public, max-age=0, s-maxage=300, stale-while-revalidate=3600";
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

function getAttr(tag, name) {
  const match = tag.match(new RegExp("\\s" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)')", "i"));
  return match ? decodeXml(match[1] ?? match[2] ?? "") : "";
}

// Real story photos only: https, not a tracking pixel, not a placeholder like src='undefined'.
export function isUsableImage(url) {
  if (typeof url !== "string") return false;
  const value = url.trim();
  if (!/^https:\/\/[^\s'"<>]+$/i.test(value)) return false;
  if (/undefined|pixel|tracking|spacer|1x1|blank\.|\.gif(\?|$)/i.test(value)) return false;
  return true;
}

// Requests a card-sized rendition instead of a full-resolution original (or a tiny thumbnail).
export function sizeImage(url) {
  return url
    .replace(/(ichef\.bbci\.co\.uk\/(?:ace|news)\/(?:standard|ws))\/\d+\//, "$1/480/")
    .replace(/(brightspotcdn\.com\/dims3\/.*?)\/resize\/[^/]+\//, "$1/resize/600/");
}

// Finds the story image in media:content, media:thumbnail, an image enclosure, or an <img> in the item HTML.
export function extractImage(item) {
  const candidates = [];
  for (const [tag] of item.matchAll(/<media:content\b[^>]*>/gi)) {
    const medium = getAttr(tag, "medium");
    const type = getAttr(tag, "type");
    if ((!medium && !type) || medium === "image" || /^image\//i.test(type)) candidates.push(getAttr(tag, "url"));
  }
  for (const [tag] of item.matchAll(/<media:thumbnail\b[^>]*>/gi)) candidates.push(getAttr(tag, "url"));
  for (const [tag] of item.matchAll(/<enclosure\b[^>]*>/gi)) {
    const type = getAttr(tag, "type");
    const url = getAttr(tag, "url");
    if (/^image\//i.test(type) || (!type && /\.(jpe?g|png|webp)(\?|$)/i.test(url))) candidates.push(url);
  }
  const html = item
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'");
  for (const [tag] of html.matchAll(/<img\b[^>]*>/gi)) candidates.push(getAttr(tag, "src"));
  const found = candidates.map((value) => String(value || "").trim()).find(isUsableImage);
  return found ? sizeImage(found) : "";
}

function publishedAt(item) {
  const raw = getTag(item, "pubDate") || getTag(item, "dc:date") || getTag(item, "published") || getTag(item, "updated");
  const time = Date.parse(raw);
  return Number.isNaN(time) ? "" : new Date(time).toISOString();
}

export function parseFeed(xml, feedSource = "") {
  return [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)]
    .map(([, item]) => {
      const source = getTag(item, "source") || feedSource;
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
        publishedAt: publishedAt(item),
        image: extractImage(item),
      };
    })
    .filter(Boolean);
}

async function fetchFeed(feed, timeoutMs = FEED_TIMEOUT_MS) {
  const { url, source = "" } = typeof feed === "string" ? { url: feed } : feed;
  const response = await fetch(url, {
    headers: { Accept: "application/rss+xml, application/xml, text/xml", "User-Agent": "Mozilla/5.0 (compatible; NewsphereBot/1.0)" },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`News feed returned ${response.status}`);
  return parseFeed(await response.text(), source);
}

export function normalize(value) {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

const GENERIC_TERMS = new Set(
  "says said say new news live latest update updates report reports reported video watch how what why who when where amid over under year years day days week weeks time first last top big make makes made get gets take takes one two three us wrap around know".split(" "),
);

function stem(word) {
  if (word.length > 4 && word.endsWith("ies")) return word.slice(0, -3) + "y";
  if (word.length > 4 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

function keyTerms(title) {
  return [...new Set(words(cleanText(title)).filter((word) => word.length > 2 && !STOPWORDS.has(word) && !GENERIC_TERMS.has(word)).map(stem))];
}

// Capitalised words after the first one: names, places and organisations in the headline.
function properTerms(title) {
  const tokens = cleanText(title).match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || [];
  return new Set(
    tokens
      .filter((token, index) => index > 0 && /^\p{Lu}/u.test(token))
      .map((token) => stem(token.toLowerCase().replace(/['’]s$/, "")))
      .filter((token) => token.length > 2 && !STOPWORDS.has(token) && !GENERIC_TERMS.has(token)),
  );
}

// A related article is attached only when its headline shares strong keyword overlap with the
// story headline (at least 2 key terms and half of the story's key terms) and, when the story names
// people, places or organisations, at least one of those names. Unrelated items are never used as padding.
export function isRelatedCoverage(story, candidate) {
  if (!story?.title || !candidate?.title) return false;
  if (candidate.url && story.url && candidate.url === story.url) return false;
  if (normalize(candidate.title) === normalize(story.title)) return false;
  const storyTerms = keyTerms(story.title);
  if (storyTerms.length < 2) return false;
  const candidateTerms = new Set(keyTerms(candidate.title));
  const shared = storyTerms.filter((term) => candidateTerms.has(term));
  if (shared.length < 2 || shared.length / storyTerms.length < 0.5) return false;
  // Title Case headlines capitalise every word, so names cannot be told apart: demand more overlap instead.
  const tokens = cleanText(story.title).match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || [];
  const capitalised = tokens.slice(1).filter((token) => token.length > 3 && /^\p{Lu}/u.test(token)).length;
  const longTokens = tokens.slice(1).filter((token) => token.length > 3).length;
  if (longTokens && capitalised / longTokens > 0.6) return shared.length >= 3 && shared.length / storyTerms.length >= 0.6;
  const names = properTerms(story.title);
  if (names.size && !shared.some((term) => names.has(term))) return false;
  return true;
}

// Two feed items about the same event (e.g. the same story from two outlets).
export function isSameStory(a, b) {
  const termsA = keyTerms(a.title);
  const termsB = new Set(keyTerms(b.title));
  const shared = termsA.filter((term) => termsB.has(term)).length;
  return shared >= 3 && shared / Math.min(termsA.length, termsB.size) >= 0.6;
}

// Programme, audio and video pages are not news stories.
function isStoryItem(item) {
  return !/bbc\.co\.uk\/(sounds|programmes|iplayer)|\/(av|videos?|audio|podcasts?)\//i.test(item.url || "");
}

async function findRelatedReporting(article) {
  const url = new URL("https://news.google.com/rss/search");
  url.searchParams.set("q", keyTerms(article.title).join(" ") || article.title);
  url.searchParams.set("hl", "en-US");
  url.searchParams.set("gl", "US");
  url.searchParams.set("ceid", "US:en");

  try {
    const matches = await fetchFeed({ url: url.toString(), source: "" }, RELATED_TIMEOUT_MS);
    const seen = new Set();
    return matches
      .filter((match) => {
        const key = normalize(match.title);
        if (seen.has(key) || !isRelatedCoverage(article, match)) return false;
        seen.add(key);
        return true;
      })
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

// Capitalised words that may legitimately precede a supplied surname (roles, honorifics, sentence words).
const NAME_PREFIX_OK = new Set(
  ("president vice secretary senator sen rep representative congressman congresswoman governor gov mayor judge justice minister prime chancellor " +
    "king queen prince princess pope dr mr mrs ms miss general gen chief director commissioner speaker leader coach ceo chair chairman chairwoman " +
    "former attorney ambassador commerce defense defence state treasury labor labour health energy interior agriculture transportation education " +
    "homeland deputy officer captain lieutenant sergeant professor prof rev saint st lord lady sir dame manager boss striker forward captain " +
    "when while although though because since until meanwhile however still now today yesterday tomorrow why how what who where whether under " +
    "without with against during despite both many some critics analysts officials supporters observers readers experts lawmakers fans " +
    "monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december " +
    "north south east west new old us uk eu un nato federal national republican democrat democratic conservative liberal").split(" "),
);

// Flags AI text that adds a first name (or other capitalised word) in front of a surname from the
// sources when that word appears nowhere in the supplied material, e.g. "Gina Lutnick" when the
// feed only said "Lutnick".
export function inventsNames(text, article) {
  const value = String(text || "");
  if (!value) return false;
  const sourceWords = new Set(
    sourceTexts(article || {}).flatMap((source) => source.match(/[\p{L}\p{N}]+/gu) || []).map((word) => word.toLowerCase()),
  );
  const pairs = /(?<![\p{L}\p{N}])(\p{Lu}\p{Ll}+)(?=\s+(\p{Lu}\p{Ll}+)(?![\p{L}\p{N}]))/gu;
  for (const match of value.matchAll(pairs)) {
    const first = match[1].toLowerCase();
    const last = match[2].toLowerCase();
    if (last.length < 3 || !sourceWords.has(last)) continue;
    if (sourceWords.has(first) || NAME_PREFIX_OK.has(first) || STOPWORDS.has(first)) continue;
    return true;
  }
  return false;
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

function promptStories(articles, mode = "full") {
  return JSON.stringify(
    articles.map((article) => ({
      title: article.title,
      source: article.source,
      originalArticleText: cleanText(article.description).slice(0, mode === "full" ? 400 : 220),
      relatedReporting: (mode === "full" ? article.related || [] : []).map((item) => ({
        title: item.title,
        source: item.source,
        description: cleanText(item.description).slice(0, 250),
      })),
    })),
  );
}

const SUMMARY_SHAPE = 'Return ONLY valid JSON, with no markdown, in exactly this shape: {"stories":[{"title":"exact original title","summary":"2-3 sentences"}]}. Include one object per supplied story and keep each title exactly unchanged. "summary" is 2-3 original sentences for homepage cards and article pages.';

const FULL_SHAPE = 'You are a careful news editor. Return ONLY valid JSON, with no markdown, in exactly this shape: {"stories":[{"title":"exact original title","summary":"2-4 sentences","whatHappened":"paragraphs separated by \\n\\n","whyItMatters":"paragraphs separated by \\n\\n"}]}. Include one object per supplied story and keep each title exactly unchanged. "summary" is 2-4 sentences for homepage cards. "whatHappened" and "whyItMatters" together form an original explainer of about 200-350 words: "whatHappened" reports the known facts in your own words; "whyItMatters" gives analysis with a clear editorial angle, explaining context, stakes, and what to watch next, framed as analysis rather than new facts.';

async function requestStories(articles, apiKey, model, timeoutMs, mode = "full") {
  const response = await fetch(GROQ_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.3,
      max_tokens: mode === "full" ? GROQ_MAX_TOKENS : GROQ_SUMMARY_MAX_TOKENS,
      // gpt-oss models reason before answering; low effort keeps those hidden tokens (and TPM use) small.
      ...(/gpt-oss/i.test(model) ? { reasoning_effort: "low" } : {}),
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            (mode === "full" ? FULL_SHAPE : SUMMARY_SHAPE) + ' Stay strictly grounded in the supplied material of that same story (its title, originalArticleText and relatedReporting): never invent facts, figures, quotes, names, dates, places, or events, never use your own background knowledge for specifics, never move details between stories, and do not speculate about specifics that are not supplied. Names and titles: use the names and job titles of people exactly as they appear in the supplied text; never add, guess, or complete a first name, middle name, title, party, age, or nationality that is not written there. If a person appears only by surname (for example "Lutnick"), refer to them only by that surname, plus a role only when the supplied text states it. If you are unsure whether a detail is supplied, leave it out. If the supplied material is thin, keep the explainer general and clearly analytical instead of adding specific details. Write in your own words; do not copy, quote, or closely paraphrase the supplied wording, and do not repeat the headline as a sentence.',
        },
        {
          role: "user",
          content: `Return ONLY a valid JSON object with one entry for every story:
${mode === "full" ? '{"stories":[{"title":"the exact original title","summary":"2-4 sentences","whatHappened":"...","whyItMatters":"..."}]}' : '{"stories":[{"title":"the exact original title","summary":"2-3 sentences"}]}'}

Stories:
${promptStories(articles, mode)}`,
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
  if (inventsNames(summary, article)) return "";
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
  if (inventsNames(combined, article)) return null;
  if (sentenceCount(whatHappened) < 2 || sentenceCount(whyItMatters) < 2) return null;
  return { whatHappened, whyItMatters, words: total };
}

// Diagnostic only: why usableBody turned a Groq body down (logged, never shown to readers).
function bodyRejectReason(article, item) {
  const whatHappened = cleanParagraphs(item.whatHappened);
  const whyItMatters = cleanParagraphs(item.whyItMatters);
  if (!whatHappened || !whyItMatters) return "missing section";
  const total = wordCount(whatHappened) + wordCount(whyItMatters);
  if (total < BODY_MIN_WORDS) return "too short (" + total + " words)";
  const combined = whatHappened + " " + whyItMatters;
  if (copiesSource(combined, article)) return "copies source wording";
  if (inventsNames(combined, article)) return "unsupported name";
  return "too few sentences";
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

function textProblems(item, article) {
  const body = [item.whatHappened, item.whyItMatters].filter(Boolean).join(" ");
  return (
    copiesSource(item.summary, article) ||
    (body && copiesSource(body, article)) ||
    inventsNames(item.summary, article) ||
    (body && inventsNames(body, article))
  );
}

// Matches returned items to the batch by exact title, or by position when one entry per story came back.
function matchItems(batch, items) {
  const byTitle = new Map(items.map((item) => [normalize(item.title), item]));
  const byIndex = items.length === batch.length ? items : null;
  return batch.map((article, index) => byTitle.get(normalize(article.title)) || (byIndex ? byIndex[index] : null));
}

async function requestBatch(batch, apiKey, model, deadline, mode = "full") {
  let items = [];
  for (let attempt = 0; attempt < GROQ_ATTEMPTS; attempt += 1) {
    const remaining = deadline - Date.now();
    if (remaining < 1000) break;
    try {
      items = await requestStories(batch, apiKey, model, Math.min(GROQ_ATTEMPT_TIMEOUT_MS, remaining), mode);
      if (!items.length) throw new Error("Groq returned no usable stories");
      // Flagged stories (copied wording, unsupported names) are dropped to briefs later instead of
      // re-requesting the whole batch, which would spend the per-minute token budget twice.
      break;
    } catch (error) {
      console.error(`Groq story attempt ${attempt + 1} failed:`, error);
      if (attempt < GROQ_ATTEMPTS - 1) {
        const suggested = error?.retryDelayMs;
        const backoff = typeof suggested === "number" ? suggested : 500 * 2 ** attempt + Math.random() * 250;
        const delay = Math.min(GROQ_MAX_RETRY_DELAY_MS, Math.max(0, backoff));
        if (deadline - Date.now() - delay < 1000) break;
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }
  return matchItems(batch, items);
}

// Per-instance cache of accepted Groq text by story, so a later refresh only asks Groq about stories
// it has not written yet. Keeps token use low and lets coverage fill in across refreshes.
const aiCache = new Map();
const AI_CACHE_MAX = 200;
const aiKey = (article) => normalize(article.title) + "|" + article.url;

function rememberAi(article, item, full) {
  const key = aiKey(article);
  const previous = aiCache.get(key);
  if (previous?.full && !full) return;
  aiCache.delete(key);
  aiCache.set(key, { item, full });
  while (aiCache.size > AI_CACHE_MAX) aiCache.delete(aiCache.keys().next().value);
}

async function generateStories(articles, apiKey, model) {
  const deadline = Date.now() + GROQ_TOTAL_BUDGET_MS;
  const itemFor = new Map();
  const fullSet = new Set(articles.slice(0, GROQ_FULL_STORIES));
  for (const article of articles) {
    const cached = aiCache.get(aiKey(article));
    if (cached && (cached.full || !fullSet.has(article))) itemFor.set(article, cached.item);
  }

  if (apiKey && model) {
    const pending = articles.filter((article) => !itemFor.has(article));
    const fullPending = pending.filter((article) => fullSet.has(article));
    const summaryPending = pending.filter((article) => !fullSet.has(article));
    const batches = [{ mode: "full", stories: fullPending }];
    for (let i = 0; i < summaryPending.length; i += GROQ_SUMMARY_BATCH) {
      batches.push({ mode: "summary", stories: summaryPending.slice(i, i + GROQ_SUMMARY_BATCH) });
    }
    // Sequential on purpose: parallel calls only trip the per-minute token limit sooner.
    for (const { mode, stories } of batches) {
      if (!stories.length) continue;
      const matched = await requestBatch(stories, apiKey, model, deadline, mode);
      stories.forEach((article, index) => {
        if (!matched[index]) return;
        itemFor.set(article, matched[index]);
        if (usableSummary(article, matched[index].summary)) {
          rememberAi(article, matched[index], mode === "full" && Boolean(usableBody(article, matched[index])));
        }
      });
    }
  } else {
    console.warn("GROQ_API_KEY or GROQ_MODEL is missing; returning briefs from feed text");
  }

  const usedSummaries = new Set();
  let groqSummariesUsed = 0;
  let bodiesUsed = 0;

  const result = articles.map((article) => {
    const item = itemFor.get(article) || null;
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
    else if (aiSummary && (item?.whatHappened || item?.whyItMatters)) console.warn("Body rejected for \"" + article.title + "\": " + bodyRejectReason(article, item));

    return {
      title: cleanText(article.title),
      source: cleanText(article.source),
      url: article.url,
      image: article.image || "",
      category: article.category || "News",
      publishedAt: article.publishedAt || "",
      rewritten: summary,
      slug: slugify(article.title, article.url),
      kind: body ? "article" : "brief",
      body: body ? { whatHappened: body.whatHappened, whyItMatters: body.whyItMatters } : null,
      sources: sourcesFor(article),
    };
  });

  // "complete" when most stories have original AI summaries: only then is the result cached for hours.
  const complete = result.length > 0 && groqSummariesUsed >= Math.ceil(result.length / 2);
  return { stories: result, groqSummariesUsed, bodiesUsed, complete };
}

// Picks up to perCategory fresh, distinct stories per category (no outlet supplies more than 3 of 4
// when another has items), then interleaves categories so the homepage mixes topics.
export function selectStories(groups, perCategory = PER_CATEGORY) {
  const seenTitles = new Set();
  const seenUrls = new Set();
  const sourceCap = Math.max(1, Math.ceil(perCategory * 0.75));
  const picked = [];
  const picks = groups.map(({ category, items }) => {
    const sorted = [...(items || [])].sort((a, b) => (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0));
    const chosen = [];
    const perSource = new Map();
    const newest = Date.parse(sorted[0]?.publishedAt) || Date.now();
    const take = (item) => {
      const key = normalize(item.title);
      if (!key || seenTitles.has(key) || seenUrls.has(item.url) || !isStoryItem(item)) return;
      if (picked.some((other) => isSameStory(item, other))) return;
      seenTitles.add(key);
      seenUrls.add(item.url);
      perSource.set(item.source, (perSource.get(item.source) || 0) + 1);
      chosen.push({ ...item, category });
      picked.push(item);
    };
    // Prefer recent items with a real photo, then fill by recency.
    for (const item of sorted) {
      if (chosen.length >= perCategory) break;
      if (!item.image || newest - (Date.parse(item.publishedAt) || 0) > 48 * 3600 * 1000) continue;
      if ((perSource.get(item.source) || 0) >= sourceCap) continue;
      take(item);
    }
    for (const item of sorted) {
      if (chosen.length >= perCategory) break;
      if ((perSource.get(item.source) || 0) >= sourceCap) continue;
      take(item);
    }
    for (const item of sorted) {
      if (chosen.length >= perCategory) break;
      take(item);
    }
    return chosen;
  });
  const out = [];
  for (let i = 0; i < perCategory; i += 1) for (const list of picks) if (list[i]) out.push(list[i]);
  return out;
}

async function buildFresh() {
  const groups = await Promise.all(
    CATEGORY_FEEDS.map(async ({ category, feeds }) => {
      const results = await Promise.allSettled(feeds.map((feed) => fetchFeed(feed)));
      for (const result of results) if (result.status === "rejected") console.warn(category + " feed failed:", result.reason?.message || result.reason);
      return { category, items: results.flatMap((result) => (result.status === "fulfilled" ? result.value : [])) };
    }),
  );
  const uniqueStories = selectStories(groups);

  if (!uniqueStories.length) throw new Error("No stories were returned by the news feeds");

  // A few related-coverage searches at a time keeps Google News from rate-limiting the burst.
  const articles = new Array(uniqueStories.length);
  let nextRelated = 0;
  await Promise.all(
    Array.from({ length: Math.min(RELATED_CONCURRENCY, uniqueStories.length) }, async () => {
      while (nextRelated < uniqueStories.length) {
        const index = nextRelated;
        nextRelated += 1;
        articles[index] = { ...uniqueStories[index], related: await findRelatedReporting(uniqueStories[index]) };
      }
    }),
  );
  return generateStories(articles, process.env.GROQ_API_KEY, process.env.GROQ_MODEL);
}

// Per-instance memory cache so article pages and the sitemap reuse a recent result
// instead of spending more Groq tokens. CDN caching (s-maxage) handles other instances.
let memo = null;
const MEMO_TTL_MS = 10 * 60 * 1000;

const MEMO_PARTIAL_TTL_MS = 90 * 1000;

export async function getStories() {
  const age = memo ? Date.now() - memo.at : Infinity;
  if (memo && ((memo.value.complete && age < MEMO_TTL_MS) || age < MEMO_PARTIAL_TTL_MS)) {
    return memo.value;
  }
  try {
    const value = await buildFresh();
    memo = { at: Date.now(), value };
    return value;
  } catch (error) {
    console.error("Failed to refresh news stories:", error);
    return { stories: [], groqSummariesUsed: 0, bodiesUsed: 0, complete: false, failed: true };
  }
}
