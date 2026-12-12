// A verse shifted with 4+ spaces is a code block in Markdown. The journal has no code, so the site and the
// CMS preview must show it as text, and the preview's first-line indent must not reach quotes or lists.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (path) => fs.readFileSync(path, "utf8");

test("code blocks are not highlighted (no dark box with inline styles around a verse)", () => {
  assert.match(read("astro.config.mjs"), /syntaxHighlight:\s*false/);
});

test("site and preview styles give code blocks the font of the text and keep their spaces", () => {
  for (const path of ["src/styles/hyperborea.css", "public/admin/preview.css"]) {
    const css = read(path);
    assert.match(css, /pre code\b[^{]*\{[^}]*font:\s*inherit/, path);
    assert.match(css, /pre\b[^{]*\{[^}]*white-space:\s*pre-wrap/, path);
  }
});

test("the preview's opening-paragraph indent stays weaker than the quote and list rules", () => {
  const css = read("public/admin/preview.css").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.ok(!/(^|,)\s*p:first-child/m.test(css), "use p:where(:first-child)");
});
