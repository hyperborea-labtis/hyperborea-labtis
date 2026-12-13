import { test } from "node:test";
import assert from "node:assert/strict";
import { markdownToHtml } from "satteri";
import { sanitize } from "../src/plugins/sanitize.mjs";
import { footnotes } from "../src/plugins/footnotes.mjs";

const render = async (md) => {
  const r = await markdownToHtml(md, { hastPlugins: [sanitize, footnotes] });
  return typeof r === "string" ? r : r.html;
};

test("a note that starts with the link form [\\[1\\]](#01) is the target of that anchor", async () => {
  const out = await render("El Faro[\\[1\\]](#01) sigue.\n\nNotas\n\n[\\[1\\]](#01) Se refiere al Faro.\n");
  assert.match(out, /<p id="01"><a href="#01">\[1\]<\/a> Se refiere/);
});

test("a body paragraph that starts with the reference does not take the note's id", async () => {
  const out = await render("[\\[2\\]](#02) abre el párrafo.\n\nNotas\n\n[\\[2\\]](#02) La nota.\n");
  assert.match(out, /<p id="02"><a href="#02">\[2\]<\/a> La nota/);
  assert.equal(out.match(/id="02"/g).length, 1);
});

test("a plain text note still wins over a paragraph that opens with its reference", async () => {
  const out = await render("[1] La nota.\n\n[\\[1\\]](#01) cita.\n");
  assert.match(out, /<p id="01">\[1\] La nota/);
});
