import { test } from "node:test";
import assert from "node:assert/strict";
import { isSafePath, isReservedPageSlug, repeatedIds, disallowedUploads } from "../src/lib/url-rules.ts";

test("ordinary old URLs are safe redirect paths", () => {
  for (const p of ["/", "/es/paper/slug", "/paper/título-viejo", "/es/node/45", "/sitemap.xml", "/es/a%20b", "/es/taxonomy/term/976/"]) {
    assert.equal(isSafePath(p), true, p);
  }
});

test("a path cannot smuggle a second _redirects rule or leave the site root", () => {
  const bad = ["/es/a\n/admin/cms.js /x.js 302", "/es/a b", "/es/a\tb", "/es/a\r", "es/a", "//evil.example", "/es//a", "/es/../admin", "/es/./a", "/es/*", "/es/:splat", "/es/a?x=1", "/es/a#b", "https://evil.example"];
  for (const p of bad) assert.equal(isSafePath(p), false, JSON.stringify(p));
});

test("page slugs taken by a fixed route or a section are reserved", () => {
  for (const s of ["index", "actividades", "buscar", "contact", "posts-3-col", "numero", "numero-9", "Mare_Sugenum", "Afinidades_electivas"]) {
    assert.equal(isReservedPageSlug(s), true, s);
  }
  for (const s of ["presentacion", "convocatorias", "sobre_hyperborea", "accesibilidad", "numeros"]) {
    assert.equal(isReservedPageSlug(s), false, s);
  }
});

test("two keyword pages with the same id are reported", () => {
  const pages = [{ id: "arte", name: "Arte" }, { id: "cine", name: "Cine" }, { id: "arte", name: "Arte." }];
  assert.deepEqual(repeatedIds(pages), ['arte: "Arte", "Arte."']);
  assert.deepEqual(repeatedIds(pages.slice(0, 2)), []);
});

test("only images and PDF files may be uploaded", () => {
  const files = ["a.jpg", "b.JPG", "c.jpeg", "d.png", "e.webp", "f.gif", "g.pdf", ".DS_Store", "x.svg", "y.html", "z.js", "noext", ".x.svg"];
  assert.deepEqual(disallowedUploads(files), ["x.svg", "y.html", "z.js", "noext", ".x.svg"]);
});
