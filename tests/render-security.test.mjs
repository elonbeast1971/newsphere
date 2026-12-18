import { test } from "node:test";
import assert from "node:assert/strict";
import { renderDocument } from "../api/_render.js";

test("JSON-LD escapes script-closing input without changing its JSON value", () => {
  const hostileValue = '</script><script>alert("xss")</script>';
  const html = renderDocument(
    '<!doctype html><html><head></head><body><div id="root"></div></body></html>',
    {
      title: "Test",
      description: "Test",
      canonical: "https://example.com/test",
      jsonLd: { headline: hostileValue },
      bodyHtml: "",
    },
  );

  const jsonLdScripts = html.match(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g) || [];
  assert.equal(jsonLdScripts.length, 1);
  assert.doesNotMatch(html, /<script>alert\("xss"\)<\/script>/);

  const serializedJson = jsonLdScripts[0].replace(/^<script type="application\/ld\+json">|<\/script>$/g, "");
  assert.deepEqual(JSON.parse(serializedJson), { headline: hostileValue });
});
