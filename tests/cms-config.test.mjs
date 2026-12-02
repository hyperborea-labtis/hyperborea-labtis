// The CMS validates what an editor types (pattern, required). Those rules must never block content that is
// already published: an editor could not save a paper without rewriting its abstract.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";

const config = YAML.parse(fs.readFileSync("public/admin/config.yml", "utf8"));
const collection = (name) => config.collections.find((c) => c.name === name);
const field = (col, name) => collection(col).fields.find((f) => f.name === name);

const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : e.name.endsWith(".md") ? [path.join(dir, e.name)] : []));
const read = (file) => {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(fs.readFileSync(file, "utf8"));
  return { data: YAML.parse(m[1]) ?? {}, body: m[2].trim() };
};

test("every pattern in the CMS config is a valid regular expression with a message", () => {
  let n = 0;
  for (const col of config.collections) {
    for (const f of col.fields ?? []) {
      if (!f.pattern) continue;
      n++;
      assert.equal(f.pattern.length, 2, `${col.name}.${f.name}: pattern is [regex, message]`);
      assert.doesNotThrow(() => new RegExp(f.pattern[0]), `${col.name}.${f.name}`);
      assert.ok(f.pattern[1].length > 20, `${col.name}.${f.name}: the message must tell the editor what to do`);
    }
  }
  assert.ok(n >= 5);
});

test("the abstract pattern accepts every published abstract and the empty one, and rejects what the site rejects", () => {
  const re = new RegExp(field("papers", "abstract").pattern[0]);
  for (const file of walk("src/content/papers")) {
    const { data } = read(file);
    assert.ok(re.test((data.abstract ?? "").trim()), `${file}: the CMS would refuse its abstract`);
  }
  const words = (k) => Array(k).fill("palabra").join(" ");
  assert.ok(re.test(""));
  assert.ok(re.test(words(30)) && re.test(words(300)));
  assert.ok(!re.test(words(29)) && !re.test(words(301)));
  assert.ok(!re.test(`${words(20)}\n${words(20)}`), "one paragraph");
  for (const bad of ["*x*", "a_b", "`x`", "# t", "[a](b)"]) assert.ok(!re.test(`${words(30)} ${bad}`), bad);
});

test("the body pattern accepts every published paper and page", () => {
  for (const [col, dir] of [["papers", "src/content/papers"], ["pages", "src/content/pages"]]) {
    const re = new RegExp(field(col, "body").pattern[0]);
    for (const file of walk(dir)) assert.ok(re.test(read(file).body), `${file}: the CMS would refuse its text`);
  }
});

// Sveltia links the files of an entry, and an unpublished entry (pull request) to its published version,
// by the i18n canonical slug key (`translationKey` by default) whenever a file holds it as a string, even
// an empty one. Every new entry saves the field as `''`, so they all collapsed into the one published entry
// with an empty key: every draft opened and deleted that entry. The key must be one no file or field uses,
// so entries are linked by their file name, which every locale shares.
test("the CMS canonical slug key is not a field and no content file holds it", () => {
  const key = config.i18n?.canonical_slug?.key ?? "translationKey";
  for (const col of config.collections) {
    assert.ok(!(col.fields ?? []).some((f) => f.name === key), `${col.name}: field "${key}" is the CMS canonical slug key`);
  }
  for (const dir of ["src/content/papers", "src/content/articles", "src/content/pages"]) {
    for (const file of walk(dir)) assert.ok(!(key in read(file).data), `${file}: holds the CMS canonical slug key "${key}"`);
  }
});

test("the slug pattern accepts every published slug", () => {
  for (const [col, dir] of [["papers", "src/content/papers"], ["articles", "src/content/articles"], ["pages", "src/content/pages"]]) {
    const re = new RegExp(field(col, "slug").pattern[0]);
    for (const file of walk(dir)) assert.ok(re.test(String(read(file).data.slug || path.basename(file, ".md"))), `${file}: slug`);
  }
});

test("a paper must name its issue: the site cannot place it otherwise", () => {
  assert.equal(field("papers", "issue").required, true);
});

test("every body field offers the horizontal rule and keeps the image and code-block components", () => {
  for (const col of ["papers", "articles", "pages"]) {
    const components = field(col, "body").editor_components ?? [];
    for (const c of ["image", "code-block", "hr"]) assert.ok(components.includes(c), `${col}.body: missing editor component ${c}`);
    assert.match(field(col, "body").hint, /Mayús\+Enter/, `${col}.body: the hint must explain the line break`);
  }
});

test("the CMS preview loads the site's reading styles from /admin (the /admin CSP forbids inline scripts)", () => {
  const html = fs.readFileSync("public/admin/index.html", "utf8");
  const cms = html.indexOf("@sveltia/cms@");
  const own = html.indexOf('src="/admin/cms.js"');
  assert.ok(cms > 0 && own > cms, "cms.js must load after the Sveltia script");
  const js = fs.readFileSync("public/admin/cms.js", "utf8");
  assert.match(js, /CMS\.registerPreviewStyle\(["']\/admin\/preview\.css["']\)/);
  const css = fs.readFileSync("public/admin/preview.css", "utf8");
  for (const sel of ["hr", "figcaption", "blockquote"]) assert.match(css, new RegExp(`(^|[\\s,])${sel}\\b[^{]*\\{`, "m"), `preview.css: no rule for ${sel}`);
});

// Loads admin/cms.js against a fake CMS and returns what it registers.
const loadCmsJs = async () => {
  const vm = await import("node:vm");
  const registered = { components: [], styles: [] };
  const CMS = {
    registerPreviewStyle: (s) => registered.styles.push(s),
    registerEditorComponent: (c) => registered.components.push(c),
  };
  vm.runInNewContext(fs.readFileSync("public/admin/cms.js", "utf8"), { CMS });
  return registered;
};

test("the «Espacio» toolbar button saves a standalone <br> line and reads one back (Markdown drops empty paragraphs)", async () => {
  const { components } = await loadCmsJs();
  const space = components.find((c) => c.id === "space");
  assert.ok(space, "cms.js must register the space component");
  assert.equal(space.trigger, "button");
  assert.equal(space.toBlock({}), "<br>");
  for (const md of ["<br>", "<br/>", "<br />", "<BR>"]) assert.ok(space.pattern.test(md), md);
  for (const md of ["texto<br>", "<br>texto", "<hr>"]) assert.ok(!space.pattern.test(md), md);
  for (const col of ["papers", "articles", "pages"]) assert.ok(field(col, "body").editor_components.includes("space"), `${col}.body: missing the space button`);
});

test("the /admin CSP lets the entry preview run: Sveltia renders it in a blob: iframe once a preview style is registered", () => {
  const headers = fs.readFileSync("public/_headers", "utf8");
  for (const route of ["/admin", "/admin/*"]) {
    const block = new RegExp(`^${route.replace(/[*/]/g, "\\$&")}\\n((?:  .*\\n?)*)`, "m").exec(headers)?.[1] ?? "";
    const csp = /Content-Security-Policy: (.*)/.exec(block)?.[1] ?? "";
    assert.match(csp, /(^|;\s*)frame-src [^;]*\bblob:/, `${route}: frame-src must allow blob: (the preview iframe)`);
  }
});
