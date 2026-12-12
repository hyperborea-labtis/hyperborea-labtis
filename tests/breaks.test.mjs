// The CMS saves Shift+Enter (a line break inside a paragraph) as a bare newline. Plain Markdown renders that
// as a space, so the `breaks` plugin turns it into <br>, like the CMS preview shows it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { markdownToHtml } from "satteri";
import { sanitize } from "../src/plugins/sanitize.mjs";
import { breaks } from "../src/plugins/breaks.mjs";
import { figures } from "../src/plugins/figures.mjs";

const render = async (md) => {
  const r = await markdownToHtml(md, { hastPlugins: [sanitize, breaks, figures] });
  return typeof r === "string" ? r : r.html;
};
const brs = (html) => (html.match(/<br\s*\/?>/g) ?? []).length;

test("Shift+Enter in the CMS (a bare newline inside a paragraph) becomes a line break", async () => {
  const out = await render("Daniela Chazarreta\nFlorencia Llarrull\n");
  assert.match(out, /<p>Daniela Chazarreta<br>\s*Florencia Llarrull<\/p>/, out);
});

test("a newline inside emphasis or a link text also breaks the line", async () => {
  assert.equal(brs(await render("*uno\ndos*\n")), 1);
  assert.equal(brs(await render("[uno\ndos](/es)\n")), 1);
});

test("Markdown hard breaks (backslash, two spaces) keep exactly one <br>", async () => {
  assert.equal(brs(await render("uno\\\ndos\n")), 1);
  assert.equal(brs(await render("uno  \ndos\n")), 1);
  assert.equal(brs(await render("uno  \ndos\ntres\n")), 2);
});

test("paragraphs, code and raw HTML blocks are left alone", async () => {
  assert.equal(brs(await render("uno\n\ndos\n")), 0);
  assert.equal(brs(await render("```\nuno\ndos\n```\n")), 0);
  assert.equal(brs(await render("`uno\ndos`\n")), 0);
  assert.equal(brs(await render("<div>\nuno\ndos\n</div>\n")), 0);
  assert.equal(brs(await render("- uno\n- dos\n")), 0);
});

test("a link whose URL is followed by a newline before ')' gets no break", async () => {
  assert.equal(brs(await render("DOI: [https://doi.org/x](https://doi.org/x\n)\n")), 0);
});

test("an image alone in its paragraph still becomes a figure", async () => {
  assert.match(await render('![a](/x.webp "Pie")\n'), /<figure>/);
});
