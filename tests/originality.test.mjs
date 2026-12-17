// Run with: node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { copiesSource, fallbackSummary, parseStories, usableBody } from "../api/_news.js";

const article = {
  title: "City council approves new transit plan after long debate",
  description:
    "The city council voted on Tuesday night to approve a new transit plan that adds bus routes and extends weekend service across the northern districts.",
  related: [
    {
      title: "Transit plan wins approval",
      description:
        "Officials said the expansion will be funded by a regional grant and construction begins next spring.",
    },
  ],
};

test("rejects an 8+ word run copied from the description", () => {
  assert.equal(copiesSource("Reports say the council voted on Tuesday night to approve a new transit plan soon.", article), true);
});

test("rejects text copied from a related snippet", () => {
  assert.equal(copiesSource("The expansion will be funded by a regional grant and construction begins next spring, analysts noted.", article), true);
});

test("rejects an 8+ word run copied from the title", () => {
  assert.equal(copiesSource("Late news: city council approves new transit plan after long debate among members of the public.", article), true);
});

test("rejects a close paraphrase with high overlap", () => {
  assert.equal(
    copiesSource(
      "The city council voted Tuesday night to approve a new transit plan adding bus routes and extending weekend service across northern districts.",
      article,
    ),
    true,
  );
});

test("accepts original wording", () => {
  assert.equal(
    copiesSource("Local leaders signed off on a transport overhaul. The decision followed hours of discussion and could reshape how residents travel.", article),
    false,
  );
});

test("a short line sharing headline words is not treated as copying", () => {
  assert.equal(copiesSource("Council backs transit changes.", article), false);
});

test("handles missing or malformed inputs without throwing", () => {
  assert.equal(copiesSource(null, article), false);
  assert.equal(copiesSource(undefined, {}), false);
  assert.equal(copiesSource("Some text here", null), false);
});

test("fallback brief is neutral, built from the headline, and not the description", () => {
  const brief = fallbackSummary(article);
  assert.match(brief, /^Brief: /);
  assert.ok(brief.includes("City council approves new transit plan"));
  assert.ok(!brief.includes("voted on Tuesday night"));
  assert.ok(!brief.includes(article.description));
});

test("fallback brief strips HTML from feed text", () => {
  const brief = fallbackSummary({ title: "<b>Storm hits coast</b>", description: "&lt;ol&gt;&lt;li&gt;Storm hits coast&lt;/li&gt;" });
  assert.ok(!/[<>]/.test(brief));
});

test("parsed summaries have feed HTML removed", () => {
  const parsed = parseStories(JSON.stringify({ stories: [{ title: "T", summary: "<p>First sentence here. Second sentence here.</p>" }] }));
  assert.equal(parsed.length, 1);
  assert.ok(!/[<>]/.test(parsed[0].summary));
});

test("body that copies the source description is rejected", () => {
  const filler = (n, seed) =>
    Array.from({ length: n }, (_, i) => "Point " + seed + i + " discusses several separate details for readers today.").join(" ");
  const copied = usableBody(article, {
    whatHappened: "The city council voted on Tuesday night to approve a new transit plan. " + filler(12, "a"),
    whyItMatters: filler(12, "b"),
  });
  assert.equal(copied, null);
});
