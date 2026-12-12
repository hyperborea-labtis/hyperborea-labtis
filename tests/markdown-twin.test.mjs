import { test } from "node:test";
import assert from "node:assert/strict";
import { paperMarkdown, absolutizeLinks } from "../src/lib/markdown-twin.ts";

const site = "https://hyperborea-labtis.org";
const base = {
  site,
  lang: "es",
  slug: "aigokeros",
  title: "Aigokeros.\n  Cuadernos “patagónicos”",
  author: "Narcisa Hirsch",
  affiliation: "UNRN",
  issue: 6,
  year: 2023,
  section: "Kino LabTIS",
  keywords: ["cine experimental", 'palabra "con comillas"'],
  abstract: "Selección de fragmentos.",
  date: "2023-11-07",
  pdf: "/sites/default/files/ct-paper/x.pdf",
  body: "Texto con [otro](/es/paper/otro) y ![fig](/sites/default/files/a.png).\n",
};
const out = paperMarkdown(base);
const [, front, text] = /^---\n([\s\S]*?)\n---\n\n([\s\S]*)$/.exec(out) ?? [];

test("the Markdown twin opens with YAML front matter and then the text", () => {
  assert.ok(front, "front matter present");
  assert.ok(text.startsWith("# Aigokeros. Cuadernos “patagónicos”\n"), "title is the H1, on one line");
  assert.ok(out.endsWith("\n") && !out.endsWith("\n\n"));
});

test("front matter names the canonical HTML page, the language and the licence", () => {
  assert.match(front, /^url: "https:\/\/hyperborea-labtis\.org\/es\/paper\/aigokeros"$/m);
  assert.match(front, /^language: "es"$/m);
  assert.match(front, /^license: "https:\/\/creativecommons\.org\/licenses\/by-nc-nd\/3\.0\/"$/m);
  assert.match(front, /^issn: "/m);
});

test("front matter carries what a reader needs to cite the text", () => {
  assert.match(front, /^author: "Narcisa Hirsch"$/m);
  assert.match(front, /^issue: 6$/m);
  assert.match(front, /^year: 2023$/m);
  assert.match(front, /^date: "2023-11-07"$/m);
  assert.match(front, /^section: "Kino LabTIS"$/m);
  assert.match(front, /^abstract: "Selección de fragmentos\."$/m);
  assert.match(front, /^pdf: "https:\/\/hyperborea-labtis\.org\/sites\/default\/files\/ct-paper\/x\.pdf"$/m);
});

test("values are quoted so quotes in a title or keyword cannot break the YAML", () => {
  assert.match(front, /^ {2}- "palabra \\"con comillas\\""$/m);
  assert.match(front, /^ {2}- "cine experimental"$/m);
});

test("optional fields that are missing are left out, not written empty", () => {
  const bare = paperMarkdown({ site, lang: "en", slug: "x", title: "T", body: "b\n" });
  assert.doesNotMatch(bare, /^(author|issue|year|date|section|abstract|pdf|keywords|affiliation):/m);
  assert.match(bare, /^language: "en"$/m);
});

test("root-relative links and images in the body become absolute, so they work outside the site", () => {
  assert.ok(text.includes("[otro](https://hyperborea-labtis.org/es/paper/otro)"));
  assert.ok(text.includes("![fig](https://hyperborea-labtis.org/sites/default/files/a.png)"));
});

test("absolutizeLinks leaves absolute, protocol-relative, anchor and mailto links alone", () => {
  const md = "[a](https://x.org/p) [b](//cdn.x/y) [c](#nota-1) [d](mailto:a@b.c) [e](/ruta)";
  assert.equal(
    absolutizeLinks(md, site),
    "[a](https://x.org/p) [b](//cdn.x/y) [c](#nota-1) [d](mailto:a@b.c) [e](https://hyperborea-labtis.org/ruta)",
  );
});

test("absolutizeLinks also fixes href and src in the few papers that use raw HTML", () => {
  assert.equal(
    absolutizeLinks('<img src="/a.png"><a href="/es/x">x</a>', site),
    '<img src="https://hyperborea-labtis.org/a.png"><a href="https://hyperborea-labtis.org/es/x">x</a>',
  );
});
