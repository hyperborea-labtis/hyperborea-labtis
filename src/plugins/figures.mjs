// Image captions (Sätteri hast plugin, Astro's Markdown processor).
//
// An editor writes the caption of an image in its "Título" field in the CMS, which saves it as the Markdown
// image title: ![alt](src "caption"). Browsers only show a title as a tooltip, so an image with a title that
// stands alone in its paragraph becomes
//   <figure><img src alt …><figcaption>caption</figcaption></figure>
// and loses the title attribute (the caption is already on the page; a tooltip would repeat it).
// `_text_` or `*text*` in the caption marks the name of a work (a painting, a book, a film): <cite>text</cite>.
// Images without a title, or inside running text, are left untouched.
// A figure the CMS saves as HTML (its "Leyenda" field: <figure><img><figcaption>…</figcaption></figure>) is
// raw HTML, which Markdown does not process, so the text of its figcaption gets the same treatment.
// The caption is built from the title as text nodes only, so it can never carry HTML. It runs AFTER the
// sanitizer and BEFORE the images plugin, which then gives the figure's <img> its WebP variants.

// `_x_` / `*x*` with no space just inside the marks and no letter or digit just outside them, so an
// underscore inside a word (foto_1_b) stays as it is.
const WORK_TITLE = /(?<![\p{L}\p{N}])([_*])(?=\S)(.+?)(?<=\S)\1(?![\p{L}\p{N}])/gu;

/**
 * Caption nodes for an image title: text, with the marked names of works as <cite>.
 * @param {string} title
 * @returns {any[]}
 */
export const captionNodes = (title) => {
  const text = title.replace(/\s+/g, " ").trim();
  /** @type {any[]} */
  const out = [];
  let last = 0;
  for (const m of text.matchAll(WORK_TITLE)) {
    if (m.index > last) out.push({ type: "text", value: text.slice(last, m.index) });
    out.push({ type: "element", tagName: "cite", properties: {}, children: [{ type: "text", value: m[2] }] });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ type: "text", value: text.slice(last) });
  return out;
};

/**
 * Marked works in the text of every <figcaption> of a piece of raw HTML (already sanitized, so its text has no
 * `<`); tags inside the caption (<em>, <a>…) are left as they are.
 * @param {string} html
 * @returns {string}
 */
const citeInHtmlCaptions = (html) =>
  html.replace(/(<figcaption(?:\s[^>]*)?>)([\s\S]*?)(<\/figcaption\s*>)/gi, (_m, open, inner, close) => {
    const marked = inner
      .split(/(<[^>]*>)/)
      .map((/** @type {string} */ part, /** @type {number} */ i) =>
        i % 2 ? part : part.replace(WORK_TITLE, "<cite>$2</cite>"),
      )
      .join("");
    return open + marked + close;
  });

/**
 * @param {any} node
 * @param {(n: any) => void} fn
 */
const walk = (node, fn) => {
  fn(node);
  if (node.children) for (const c of node.children) walk(c, fn);
};

/** @type {import("satteri").HastPluginDefinition} */
export const figures = {
  name: "figures",
  before(root, ctx) {
    walk(root, (n) => {
      if (n.type === "raw" && typeof n.value === "string" && /<figcaption/i.test(n.value)) {
        const value = citeInHtmlCaptions(n.value);
        if (value !== n.value) ctx.replaceNode(n, { type: "raw", value });
        return;
      }
      if (n.type !== "element" || n.tagName !== "p") return;
      const kids = (n.children ?? []).filter((/** @type {any} */ c) => !(c.type === "text" && !c.value.trim()));
      const img = kids.length === 1 && kids[0].type === "element" && kids[0].tagName === "img" ? kids[0] : null;
      const title = img && typeof img.properties?.title === "string" ? img.properties.title.trim() : "";
      if (!title) return;
      const { title: _caption, ...properties } = img.properties;
      ctx.replaceNode(n, {
        type: "element",
        tagName: "figure",
        properties: {},
        children: [
          { type: "element", tagName: "img", properties, children: [] },
          { type: "element", tagName: "figcaption", properties: {}, children: captionNodes(title) },
        ],
      });
    });
  },
};
