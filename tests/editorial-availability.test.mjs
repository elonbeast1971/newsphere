import { test } from "node:test";
import assert from "node:assert/strict";
import stories from "../api/stories.js";
import article from "../api/article.js";
import sitemap from "../api/sitemap.js";

function response() {
  return {
    headers: {},
    statusCode: 200,
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
    end(value) { this.body = value; return this; },
  };
}

const request = { method: "GET", url: "/article/test", headers: { host: "example.com" } };

test("stories fail closed instead of returning generated content", async () => {
  const res = response();
  await stories(request, res);
  assert.equal(res.statusCode, 503);
  assert.equal(res.headers["Cache-Control"], "no-store");
  assert.deepEqual(res.body, { error: "Editorial news service is not configured" });
});

test("stories reject unsupported methods", async () => {
  const res = response();
  await stories({ ...request, method: "POST" }, res);
  assert.equal(res.statusCode, 405);
  assert.equal(res.headers.Allow, "GET");
});

test("legacy article routes return an uncached unavailable response", async () => {
  const res = response();
  await article(request, res);
  assert.equal(res.statusCode, 503);
  assert.equal(res.headers["Cache-Control"], "no-store");
  assert.match(res.body, /Stories temporarily unavailable/);
  assert.match(res.body, /name="robots" content="noindex"/);
});

test("sitemap retains public policy links without legacy stories", async () => {
  const res = response();
  await sitemap(request, res);
  assert.equal(res.statusCode, 200);
  assert.match(res.body, /\/about/);
  assert.doesNotMatch(res.body, /\/article\//);
  assert.equal(res.headers["Cache-Control"], "no-store");
});
