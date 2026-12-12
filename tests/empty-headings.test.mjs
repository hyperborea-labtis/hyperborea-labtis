// Imported bodies open with `## <title>` + `* * *`. Editors clear the repeated title in the CMS and leave the
// heading itself behind, which renders as `<h2 id="">`: invalid HTML that fails the `a11y` check on main
// and blocks every editor's publish. The `emptyHeadings` plugin drops a heading that has nothing to read.
import { test } from "node:test";
import assert from "node:assert/strict";
import { markdownToHtml } from "satteri";
import { sanitize } from "../src/plugins/sanitize.mjs";
import { emptyHeadings } from "../src/plugins/empty-headings.mjs";
import { figures } from "../src/plugins/figures.mjs";

const render = async (md) => {
  const r = await markdownToHtml(md, { hastPlugins: [sanitize, emptyHeadings, figures] });
  return typeof r === "string" ? r : r.html;
};
const headings = (html) => (html.match(/<h[1-6][\s>]/g) ?? []).length;

test("an empty heading before a separator is dropped, and the rest of the body stays", async () => {
  const out = await render("## \n\n***\n\nPrimer párrafo.\n");
  assert.equal(headings(out), 0, out);
  assert.match(out, /<hr\s*\/?>/, out);
  assert.match(out, /<p>Primer párrafo\.<\/p>/, out);
});

test("an empty heading of any level is dropped", async () => {
  for (const level of ["#", "##", "###", "####", "#####", "######"]) {
    assert.equal(headings(await render(`${level}\n\nTexto.\n`)), 0, level);
  }
});

test("a heading that only holds spaces or a non-breaking space is dropped", async () => {
  assert.equal(headings(await render("## &nbsp;\n\nTexto.\n")), 0);
  assert.equal(headings(await render("## <br>\n\nTexto.\n")), 0);
});

test("a heading with text stays, with its text", async () => {
  const out = await render("## Notas\n\nTexto.\n");
  assert.match(out, /<h2[^>]*>Notas<\/h2>/, out);
});

test("a heading whose only content is an image or emphasis stays", async () => {
  assert.equal(headings(await render("## ![Plano](/x.webp)\n")), 1);
  assert.equal(headings(await render("## _Notas_\n")), 1);
});
