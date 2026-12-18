// Run with: node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { CATEGORIES, extractImage, inventsNames, isRelatedCoverage, isUsableImage, parseFeed, selectStories, usableBody } from "../api/_news.js";

const lutnick = {
  title: "Lutnick faces calls to quit as he rejects blame for Nvidia chip smuggling",
  description: "The commerce secretary told senators he was not responsible.",
  url: "https://example.com/lutnick",
};

test("related coverage needs strong headline overlap", () => {
  assert.equal(isRelatedCoverage(lutnick, { title: "Commerce Secretary Lutnick shifts blame over Nvidia AI chip smuggling", url: "https://a.example/1" }), true);
  assert.equal(isRelatedCoverage(lutnick, { title: "Nvidia shares rise as chip demand stays strong", url: "https://a.example/2" }), false);
  assert.equal(isRelatedCoverage(lutnick, { title: "Trump says tariffs will stay in place", url: "https://a.example/3" }), false);
  assert.equal(isRelatedCoverage(lutnick, { title: lutnick.title, url: "https://a.example/4" }), false);
});

test("title case headlines need extra overlap before a source is attached", () => {
  const markets = { title: "US Stocks Soar on Exuberance Around AI Trade: Markets Wrap", url: "https://b.example/0" };
  assert.equal(isRelatedCoverage(markets, { title: "Stocks Fall After Manufacturing Data as Oil Climbs: Markets Wrap", url: "https://b.example/1" }), false);
  assert.equal(isRelatedCoverage(markets, { title: "Stocks Soar as AI Trade Exuberance Returns", url: "https://b.example/2" }), true);
});

test("flags a first name that is not in the supplied material", () => {
  assert.equal(inventsNames("Commerce Secretary Gina Lutnick defended the decision before senators.", lutnick), true);
  assert.equal(inventsNames("Commerce Secretary Lutnick defended the decision before senators.", lutnick), false);
  assert.equal(inventsNames("Lutnick told senators the blame lay elsewhere. When Lutnick spoke, critics pushed back.", lutnick), false);
  const withName = { ...lutnick, description: "Howard Lutnick told senators he was not responsible." };
  assert.equal(inventsNames("Howard Lutnick defended the decision.", withName), false);
});

test("bodies that invent a first name are rejected", () => {
  const sentence = (i) => "Point " + i + " covers the hearing in plain terms for readers today and adds context.";
  const filler = (n, seed) => Array.from({ length: n }, (_, i) => sentence(seed + i)).join(" ");
  const body = usableBody(lutnick, { whatHappened: "Gina Lutnick appeared before senators. " + filler(10, 0), whyItMatters: filler(10, 20) });
  assert.equal(body, null);
});

test("extracts real feed images and skips placeholders and tracking pixels", () => {
  assert.equal(
    extractImage('<title>x</title><media:thumbnail width="240" height="135" url="https://ichef.bbci.co.uk/ace/standard/240/cpsprodpb/a/live/b.jpg"/>'),
    "https://ichef.bbci.co.uk/ace/standard/480/cpsprodpb/a/live/b.jpg",
  );
  assert.equal(extractImage("<content:encoded><![CDATA[<img src='undefined' alt='x' /><p>text</p>]]></content:encoded>"), "");
  assert.equal(extractImage("<description>&lt;img src='https://media.npr.org/include/images/tracking/npr-rss-pixel.png' /&gt;</description>"), "");
  assert.equal(extractImage('<enclosure url="https://cdn.example.com/a.mp3" type="audio/mpeg"/>'), "");
  assert.equal(extractImage('<enclosure url="https://cdn.example.com/a.jpg" type="image/jpeg"/>'), "https://cdn.example.com/a.jpg");
  assert.equal(isUsableImage("http://insecure.example.com/a.jpg"), false);
});

test("parseFeed keeps the publication date, image and feed source", () => {
  const xml = '<rss><channel><item><title>Rates held</title><link>https://example.com/r</link><pubDate>Thu, 17 Dec 2026 15:34:08 GMT</pubDate><description>Text</description><media:thumbnail url="https://cdn.example.com/r.jpg"/></item></channel></rss>';
  const [item] = parseFeed(xml, "BBC News");
  assert.equal(item.source, "BBC News");
  assert.equal(item.publishedAt, "2026-12-17T15:34:08.000Z");
  assert.equal(item.image, "https://cdn.example.com/r.jpg");
});

test("selectStories fills every category without duplicates and interleaves topics", () => {
  const groups = CATEGORIES.map((category, c) => ({
    category,
    items: Array.from({ length: 6 }, (_, i) => ({
      title: ["alpha", "bravo", "charlie", "delta", "echo", "foxtrot", "golf"][c] + " " + ["harbor", "island", "jungle", "kettle", "lantern", "meadow"][i] + " " + ["orbit", "prairie", "quartz", "rocket", "saddle", "timber", "umbrella"][(c + i) % 7] + " story",
      url: "https://example.com/" + category + "/" + i,
      source: i % 2 ? "Outlet A" : "Outlet B",
      publishedAt: new Date(Date.UTC(2026, 11, 17, 12, i)).toISOString(),
      image: "",
    })),
  }));
  groups[1].items.push({ ...groups[0].items[0] });
  const picked = selectStories(groups, 4);
  assert.equal(picked.length, CATEGORIES.length * 4);
  assert.equal(new Set(picked.map((s) => s.url)).size, picked.length);
  for (const category of CATEGORIES) assert.equal(picked.filter((s) => s.category === category).length, 4);
  assert.deepEqual(picked.slice(0, CATEGORIES.length).map((s) => s.category), CATEGORIES);
});
