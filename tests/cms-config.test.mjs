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
  const registered = { components: [], styles: [], events: [] };
  const CMS = {
    registerEventListener: (e) => registered.events.push(e),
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

test("the alignment buttons save a Markdown block inside a <div class=\"text-align-…\"> and read it back", async () => {
  const { components } = await loadCmsJs();
  for (const [id, side] of [["align-right", "right"], ["align-center", "center"]]) {
    const c = components.find((x) => x.id === id);
    assert.ok(c, `cms.js must register ${id}`);
    assert.equal(c.trigger, "button");
    const md = c.toBlock({ text: "_Et moi aussi je suis peintre._\nGuillaume Apollinaire (1914)" });
    // Blank lines inside the div keep the text Markdown (italics, line breaks) instead of raw HTML.
    assert.equal(md, `<div class="text-align-${side}">\n\n_Et moi aussi je suis peintre._\nGuillaume Apollinaire (1914)\n\n</div>`);
    const m = c.pattern.exec(`Párrafo.\n\n${md}\n\nOtro párrafo.`);
    assert.ok(m, `${id}: the pattern must find the block among other paragraphs`);
    assert.equal(c.fromBlock(m).text, "_Et moi aussi je suis peintre._\nGuillaume Apollinaire (1914)");
    assert.ok(!c.pattern.test('<div class="otra-clase">\n\ntexto\n\n</div>'), `${id}: only its own class`);
    const other = components.find((x) => x.id !== id && /^align-/.test(x.id));
    assert.ok(!c.pattern.test(other.toBlock({ text: "texto" })), `${id}: must not claim the other alignment's block`);
    for (const col of ["papers", "articles", "pages"]) assert.ok(field(col, "body").editor_components.includes(id), `${col}.body: missing the ${id} button`);
  }
});

test("the site and the CMS preview style the aligned blocks the same way, in every page (not only in papers)", () => {
  const site = fs.readFileSync("src/styles/hyperborea.css", "utf8");
  const preview = fs.readFileSync("public/admin/preview.css", "utf8");
  for (const side of ["right", "center"]) {
    assert.match(site, new RegExp(`\\.hb-article \\.text-align-${side} p\\s*\\{[^}]*text-align:\\s*${side}`));
    assert.match(preview, new RegExp(`\\.text-align-${side} p\\s*\\{[^}]*text-align:\\s*${side}`));
  }
});

test("the «Alinear a la derecha» preview shows the formatting, not the Markdown, and escapes HTML", async () => {
  const { components } = await loadCmsJs();
  const preview = components.find((c) => c.id === "align-right").toPreview;
  assert.equal(
    preview({ text: "derecha, _derecha_, **derecha**, *otra*" }),
    '<div class="text-align-right"><p>derecha, <em>derecha</em>, <strong>derecha</strong>, <em>otra</em></p></div>',
  );
  assert.equal(preview({ text: "_Et moi_\nGuillaume\n\nSegundo" }), '<div class="text-align-right"><p><em>Et moi</em><br>Guillaume</p><p>Segundo</p></div>');
  assert.match(preview({ text: "[Hyperborea](https://hyperborea-labtis.org/a_b_c)" }), /<a href="https:\/\/hyperborea-labtis\.org\/a_b_c">Hyperborea<\/a>/, "underscores in a URL are not italics");
  assert.match(preview({ text: "mi_variable_x y \\_literal\\_" }), /mi_variable_x y _literal_/, "intra-word and escaped underscores stay");
  assert.doesNotMatch(preview({ text: "<script>alert(1)</script> [x](javascript:alert(1))" }), /<script|href="javascript/);
});

// Sveltia's relation menu keys its options by the term's name: two terms with the same name break
// «Palabras clave». `unique` makes the CMS refuse to save the second one.
test("the CMS refuses a keyword that already exists, and no keyword is repeated", () => {
  const vocabulary = collection("vocabulary");
  assert.equal(vocabulary.fields.find((f) => f.name === "name").unique, true);
  const names = fs.readdirSync(vocabulary.folder).map((f) => JSON.parse(fs.readFileSync(path.join(vocabulary.folder, f), "utf8")).name.trim());
  assert.deepEqual(names.filter((n, i) => names.indexOf(n) !== i), [], "a repeated term could not be saved again");
});

// Bodies imported from the old site open with a horizontal line, which left their first paragraph without the
// indent of a body that opens with text. Only a leading line: a section break inside the text keeps its layout.
test("the paragraph after a leading horizontal line is indented, on the site and in the CMS preview", () => {
  for (const [file, selector] of [["src/styles/hyperborea.css", ".hb-article-body > hr:first-child + p"], ["public/admin/preview.css", ":where(hr:first-child) + p"]]) {
    const rules = [...fs.readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^}]*)\}/g)];
    const indented = rules.filter(([, , body]) => /text-indent:\s*1\.5em/.test(body)).flatMap(([, sel]) => sel.split(",").map((s) => s.trim()));
    assert.ok(indented.includes(selector), `${file}: no indent after a leading line`);
    assert.ok(!indented.some((s) => /(^|[\s>])hr \+ p$/.test(s)), `${file}: a line inside the text must not indent`);
  }
});

// The part of an Immutable Map the save hook uses: every change returns a new Map, and setting the value a
// key already holds returns the same one.
class FakeMap {
  #items;
  constructor(object) {
    this.#items = new Map(Object.entries(object).map(([k, v]) => [k, v && typeof v === "object" && !(v instanceof FakeMap) ? new FakeMap(v) : v]));
  }
  get(key) {
    return this.#items.get(key);
  }
  set(key, value) {
    if (this.#items.get(key) === value) return this;
    const next = new FakeMap({});
    next.#items = new Map(this.#items).set(key, value);
    return next;
  }
  setIn([head, ...rest], value) {
    return this.set(head, rest.length ? this.get(head).setIn(rest, value) : value);
  }
  forEach(fn) {
    this.#items.forEach((v, k) => fn(v, k));
  }
}

// Runs the preSave hook of cms.js on an entry with these field values; undefined means "save as typed".
const saveEntry = async (data, translations = {}) => {
  const { events } = await loadCmsJs();
  const hook = events.find((e) => e.name === "preSave");
  assert.ok(hook, "cms.js must register a preSave hook");
  const i18n = Object.fromEntries(Object.entries(translations).map(([code, d]) => [code, { data: d }]));
  return hook.handler({ entry: new FakeMap({ data, i18n }) });
};

test("saving adds mailto: to a link whose address is a bare email, in every language", async () => {
  const saved = await saveEntry(
    { title: "Seminario", body: "Escribir a [a.b@gmail.com](a.b@gmail.com) o a [la organización](org.labtis@uns.edu.ar)." },
    { en: { body: "Write to [us](a.b@gmail.com)." }, fr: { body: "Sans courriel." } },
  );
  assert.equal(saved.get("data").get("body"), "Escribir a [a.b@gmail.com](mailto:a.b@gmail.com) o a [la organización](mailto:org.labtis@uns.edu.ar).");
  assert.equal(saved.get("data").get("title"), "Seminario");
  assert.equal(saved.get("i18n").get("en").get("data").get("body"), "Write to [us](mailto:a.b@gmail.com).");
  assert.equal(saved.get("i18n").get("fr").get("data").get("body"), "Sans courriel.");
});

test("a bare email address is also fixed when the link has a title or angle brackets", async () => {
  const saved = await saveEntry({ body: '[a](x@y.com "Correo") y [b](<x@y.com>)' });
  assert.equal(saved.get("data").get("body"), '[a](mailto:x@y.com "Correo") y [b](<mailto:x@y.com>)');
});

test("saving leaves everything else as typed", async () => {
  for (const body of [
    "[a@b.com](mailto:a@b.com)",
    "Correo en texto: a@b.com (a@b.com)",
    "[web](https://user@example.com/x)",
    "![foto](/sites/default/files/foto@2x.png)",
    "![foto](foto@2x.png)",
    "[sección](#nota@1)",
  ]) {
    assert.equal(await saveEntry({ body, draft: false }, { en: { body } }), undefined, body);
  }
});

test("a translation without field values never blocks the save", async () => {
  const { events } = await loadCmsJs();
  const hook = events.find((e) => e.name === "preSave");
  const entry = new FakeMap({ data: { body: "[a](x@y.com)" }, i18n: { en: {} } });
  assert.equal(hook.handler({ entry }).get("data").get("body"), "[a](mailto:x@y.com)");
});

test("an unexpected entry shape never blocks the save: the entry is kept as typed", async () => {
  const { events } = await loadCmsJs();
  const hook = events.find((e) => e.name === "preSave");
  assert.equal(hook.handler({ entry: new FakeMap({}) }), undefined);
});
