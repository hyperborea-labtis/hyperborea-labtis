import { test } from "node:test";
import assert from "node:assert/strict";
import { markdownToHtml } from "satteri";
import { sanitizeHtml, isSafeUrl, sanitize } from "../src/plugins/sanitize.mjs";
import { footnotes } from "../src/plugins/footnotes.mjs";

const render = async (md) => {
  const r = await markdownToHtml(md, { hastPlugins: [sanitize, footnotes] });
  return typeof r === "string" ? r : r.html;
};

test("drops script/style/iframe blocks with their content", () => {
  assert.equal(sanitizeHtml("a<script>alert(1)</script>b"), "ab");
  assert.equal(sanitizeHtml('<iframe src="https://evil.example"></iframe>x'), "x");
  assert.equal(sanitizeHtml("<style>body{display:none}</style>x"), "x");
  assert.equal(sanitizeHtml("<SCRIPT\n>alert(1)</SCRIPT >x"), "x");
  assert.equal(sanitizeHtml("<svg onload=alert(1)><circle/></svg>x"), "x");
});

test("removes event handlers and style, keeps safe attributes", () => {
  assert.equal(sanitizeHtml('<img src="/a.jpg" onerror="alert(1)" alt="x">'), '<img src="/a.jpg" alt="x">');
  assert.equal(sanitizeHtml('<td style="vertical-align: bottom;" colspan="2">x</td>'), '<td colspan="2">x</td>');
  assert.equal(sanitizeHtml("<p onclick=alert(1) id=n>x</p>"), '<p id="n">x</p>');
});

test("rejects dangerous URLs, including obfuscated schemes", () => {
  for (const bad of [
    "javascript:alert(1)",
    " JaVaScRiPt:alert(1)",
    "java\tscript:alert(1)",
    "&#106;avascript:alert(1)",
    "&#x6A;avascript:alert(1)",
    "javascript&colon;alert(1)",
    "java&Tab;script:alert(1)",
    "data:text/html;base64,PHNjcmlwdD4=",
    "vbscript:x",
    "jav&#x0A;ascript:alert(1)",
  ]) {
    assert.equal(isSafeUrl(bad), false, bad);
    assert.equal(sanitizeHtml(`<a href="${bad}">x</a>`), "<a>x</a>", bad);
  }
  for (const ok of ["/es/paper/x", "#01", "?page=2", "https://a.example/?a=1&b=2", "http://a.example", "mailto:a@b.co", "tel:+54123", "relativo/x.html", "../x"]) {
    assert.equal(isSafeUrl(ok), true, ok);
  }
});

test("data: only for images", () => {
  assert.equal(sanitizeHtml('<img src="data:image/png;base64,AAAA">'), '<img src="data:image/png;base64,AAAA">');
  assert.equal(sanitizeHtml('<img src="data:text/html;base64,AAAA">'), "<img>");
  assert.equal(sanitizeHtml('<a href="data:image/png;base64,AAAA">x</a>'), "<a>x</a>");
});

test("keeps the markup the content really uses", () => {
  const html =
    '<figure role="group" class="caption caption-img align-center"><img alt="Figura 4" data-entity-type="file" data-entity-uuid="163420b3" height="389" src="/sites/default/files/inline-images/fig4.jpg" width="518"><figcaption>Fig. 4</figcaption></figure>';
  assert.equal(sanitizeHtml(html), html);
  assert.equal(sanitizeHtml('<a id="04"></a>'), '<a id="04"></a>');
  const table = '<table><tbody><tr><td colspan="2"><em>x</em></td></tr></tbody></table>';
  assert.equal(sanitizeHtml(table), table);
});

test("obsolete presentational table attributes are dropped (HTML validity); a centred table keeps its centring as a class", () => {
  const old =
    '<table align="center" border="0" cellpadding="1" cellspacing="10" summary="x" width="500"><tbody><tr align="left" valign="top"><td align="right" valign="middle" width="40" height="9" colspan="2">a</td><th scope="col" align="center">b</th></tr></tbody></table>';
  assert.equal(
    sanitizeHtml(old),
    '<table class="align-center"><tbody><tr><td colspan="2">a</td><th scope="col">b</th></tr></tbody></table>',
  );
  // an existing class is kept next to it; other alignments just disappear
  assert.equal(sanitizeHtml('<table align="center" class="x"><tr><td>a</td></tr></table>'), '<table class="x align-center"><tr><td>a</td></tr></table>');
  assert.equal(sanitizeHtml('<table align="left"><tr><td>a</td></tr></table>'), "<table><tr><td>a</td></tr></table>");
  assert.equal(sanitizeHtml('<table data-align="center"><tr><td>a</td></tr></table>'), '<table data-align="center"><tr><td>a</td></tr></table>');
});

test("target=_blank gets rel=noopener noreferrer", () => {
  assert.equal(
    sanitizeHtml('<a href="https://a.example" target="_blank">x</a>'),
    '<a href="https://a.example" target="_blank" rel="noopener noreferrer">x</a>',
  );
});

test("strips comments, doctype, php and keeps stray < as text", () => {
  assert.equal(sanitizeHtml("a<!-- c -->b<!DOCTYPE html>c<?php x ?>d"), "abcd");
  assert.equal(sanitizeHtml("1 < 2"), "1 &lt; 2");
  assert.ok(!/<script/i.test(sanitizeHtml("<scr<script>ipt>alert(1)</scr</script>ipt>")));
});

test("is idempotent", () => {
  const dirty = '<p onclick="x" style="a:b">a <script>x</script><img src=y onerror=z> <a href="javascript:1" target=_blank>q</a> 1 < 2</p>';
  const once = sanitizeHtml(dirty);
  assert.equal(sanitizeHtml(once), once);
});

test("pipeline: raw inline script split across nodes is removed with its content", async () => {
  const out = await render("Hola <script>alert(1)</script> fin\n");
  assert.ok(!out.includes("<script"), out);
  assert.ok(!out.includes("alert(1)"), out);
  assert.ok(out.includes("Hola") && out.includes("fin"), out);
});

test("pipeline: javascript: links and onerror images from Markdown/raw HTML are neutralised", async () => {
  const out = await render('[x](javascript:alert(3)) <img src=x onerror=alert(2)>\n\n<div onclick="x()"><p style="color:red">bloque</p></div>\n');
  assert.ok(!/javascript:/i.test(out), out);
  assert.ok(!/onerror|onclick|style=/i.test(out), out);
  assert.ok(out.includes("bloque"), out);
});

test("pipeline: normal Markdown and footnote anchors still work", async () => {
  const out = await render("Texto con [enlace](https://a.example/x) y nota.[\\[1\\]](#01)\n\n\\[1\\] La nota.\n");
  assert.ok(out.includes('<a href="https://a.example/x">enlace</a>'), out);
  assert.ok(out.includes('<p id="01">'), out);
});

test("pipeline: editors' separators and line breaks survive (*** from the CMS, <hr>/<br> typed in Markdown mode, Shift+Enter)", async () => {
  const out = await render("Uno\n\n***\n\nDos<br>tres\n\n<hr>\n\nCuatro\\\ncinco\n");
  assert.equal((out.match(/<hr\s*\/?>/g) ?? []).length, 2, out);
  assert.equal((out.match(/<br\s*\/?>/g) ?? []).length, 2, out);
});

test("pipeline: a standalone <br> between paragraphs (the CMS «Espacio» button) stays as a block", async () => {
  const out = await render("Uno\n\n<br>\n\nDos\n");
  assert.match(out, /<\/p>\s*<br>\s*<p>/, out);
});

test("a stray & in the text of raw HTML (a figure caption: «Padovanino & estampa») is encoded, entities stay", () => {
  assert.equal(sanitizeHtml("<figcaption>Il Padovanino & estampa</figcaption>"), "<figcaption>Il Padovanino &amp; estampa</figcaption>");
  assert.equal(sanitizeHtml("<p>A&B y C &amp; D &nbsp;&#233;&#xE9;&eacute;</p>"), "<p>A&amp;B y C &amp; D &nbsp;&#233;&#xE9;&eacute;</p>");
});

test("a stray & in an attribute value is encoded too, and none is encoded twice", () => {
  assert.equal(sanitizeHtml('<a href="/x?a=1&b=2" title="A & B">x</a>'), '<a href="/x?a=1&amp;b=2" title="A &amp; B">x</a>');
  assert.equal(sanitizeHtml('<a href="/x?a=1&amp;b=2">x</a>'), '<a href="/x?a=1&amp;b=2">x</a>');
});

test("trailing spaces at the end of a line of raw HTML (the aligned block the CMS writes) are dropped", () => {
  assert.equal(sanitizeHtml('<div class="text-align-right"> \n<p>uno</p>\n</div>'), '<div class="text-align-right">\n<p>uno</p>\n</div>');
  assert.equal(sanitizeHtml("<p>uno  \ndos\t\n</p>"), "<p>uno\ndos\n</p>");
});

test("a space that ends an inline fragment is kept: it separates two words", () => {
  assert.equal(sanitizeHtml("<em>uno</em> "), "<em>uno</em> ");
});

test("an HTML block that ends in spaces (<div class=\"text-align-right\"> then a blank line) leaves none in the page", async () => {
  const out = await render('<div class="text-align-right"> \n\n«Las palomitas del campo /\n\n</div>\n');
  assert.doesNotMatch(out, /[ \t]\r?\n/, JSON.stringify(out));
  assert.match(out, /<div class="text-align-right">/, out);
});

test("a space between an inline HTML fragment and the next word stays", async () => {
  assert.match(await render("uno <em>dos</em> tres\n"), /<p>uno <em>dos<\/em> tres<\/p>/);
});
