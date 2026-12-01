// An image's title (the "Título" of the image in the CMS) is its caption: it is shown under the image as a
// <figcaption>, not hidden in a tooltip. Images without a title render exactly as before.
import { test } from "node:test";
import assert from "node:assert/strict";
import { markdownToHtml } from "satteri";
import { sanitize } from "../src/plugins/sanitize.mjs";
import { footnotes } from "../src/plugins/footnotes.mjs";
import { figures } from "../src/plugins/figures.mjs";
import { imagesWith } from "../src/plugins/images.mjs";

const render = async (md, hastPlugins = [sanitize, footnotes, figures]) => {
  const r = await markdownToHtml(md, { hastPlugins });
  return typeof r === "string" ? r : r.html;
};

test("an image with a title alone in its paragraph becomes a figure with the title as caption", async () => {
  const out = await render('Texto.\n\n![Mujer arrodillada](/a.jpg "Juan Manuel Blanes. La Cautiva. 1880")\n\nMás texto.\n');
  assert.match(out, /<figure><img src="\/a\.jpg" alt="Mujer arrodillada"><figcaption>Juan Manuel Blanes\. La Cautiva\. 1880<\/figcaption><\/figure>/);
  assert.ok(!/title=/.test(out), `the title must not stay as a tooltip: ${out}`);
  assert.ok(!/<p>\s*<figure|<p><img/.test(out), out);
});

test("_text_ or *text* in the title is the name of a work: <cite>", async () => {
  const out = await render('![x](/a.jpg "Juan Manuel Blanes. _La Cautiva_. 1880. *Otra obra*")\n');
  assert.match(out, /<figcaption>Juan Manuel Blanes\. <cite>La Cautiva<\/cite>\. 1880\. <cite>Otra obra<\/cite><\/figcaption>/);
});

test("underscores inside a word are not italics", async () => {
  const out = await render('![x](/a.jpg "Archivo foto_1_b del museo")\n');
  assert.match(out, /<figcaption>Archivo foto_1_b del museo<\/figcaption>/);
});

test("HTML in the title is shown as text, never run", async () => {
  const out = await render('![x](/a.jpg "Pie <script>alert(1)</script> <b>x</b>")\n');
  assert.ok(!/<script|<b>/.test(out), out);
  assert.match(out, /<figcaption>Pie &lt;script&gt;alert\(1\)&lt;\/script&gt; &lt;b&gt;x&lt;\/b&gt;<\/figcaption>/);
});

test("an image without a title renders exactly as before", async () => {
  const md = "![Figura 5](/a.jpg)\n\nJuan Manuel Blanes. *La Cautiva*. 1880\n";
  assert.equal(await render(md), await render(md, [sanitize, footnotes]));
  assert.match(await render(md), /<p><img src="\/a\.jpg" alt="Figura 5"><\/p>/);
});

test("an image with a title inside running text is left as it is", async () => {
  const md = 'Ver ![icono](/i.png "Icono") en la línea.\n';
  assert.equal(await render(md), await render(md, [sanitize, footnotes]));
});

test("pipeline: the figure's image still gets its WebP variants and real size", async () => {
  const manifest = {
    "/sites/default/files/inline-images/fig5.jpg": { width: 2000, height: 1500, hero: [{ file: "fig-hero960-aaaaaaaa.webp", width: 960, height: 720 }] },
  };
  const out = await render('![x](/sites/default/files/inline-images/fig5.jpg "Pie")\n', [sanitize, footnotes, figures, imagesWith(() => manifest)]);
  assert.match(out, /^<figure><img [^>]+><figcaption>Pie<\/figcaption><\/figure>/);
  assert.match(out, /srcset="\/_img\/fig-hero960-aaaaaaaa\.webp 960w"/);
  assert.match(out, /width="2000"/);
  assert.match(out, /loading="lazy"/);
});
