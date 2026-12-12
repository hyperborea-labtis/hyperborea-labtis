// Empty headings (Sätteri hast plugin, Astro's Markdown processor).
//
// Imported bodies open with `## <title>` followed by a separator. Editors clear the repeated title in the CMS
// and leave the heading itself behind (`## ` on its own line), which would render as `<h2 id="">`: invalid HTML
// (empty heading, empty id) that fails the `a11y` check and blocks the publishing of every draft. A heading
// with nothing to read is dropped; one that holds text, an image or any other embedded content stays.
// Runs right after the sanitizer, so an `<h2><br></h2>` written as raw HTML is judged on what is left of it.

const HEADING = /^h[1-6]$/;
/** Elements that count as content even without text. */
const EMBED = new Set(["img", "svg", "picture", "video", "audio", "iframe", "object", "embed", "canvas"]);
const EMBED_IN_RAW = /<\s*(img|svg|picture|video|audio|iframe|object|embed|canvas)\b/i;

/**
 * Does this node show anything: text, or an embedded element?
 * @param {any} node
 * @returns {boolean}
 */
const hasContent = (node) => {
  if (node.type === "text") return node.value.trim() !== "";
  if (node.type === "raw") return EMBED_IN_RAW.test(node.value) || node.value.replace(/<[^>]*>/g, "").trim() !== "";
  if (node.type === "element" && EMBED.has(node.tagName)) return true;
  return (node.children ?? []).some(hasContent);
};

/**
 * @param {any} node
 * @param {(n: any) => void} fn
 */
const walk = (node, fn) => {
  fn(node);
  if (node.children) for (const c of node.children) walk(c, fn);
};

/** @type {import("satteri").HastPluginDefinition} */
export const emptyHeadings = {
  name: "empty-headings",
  before(root, ctx) {
    walk(root, (n) => {
      if (n.type === "element" && HEADING.test(n.tagName) && !hasContent(n)) ctx.removeNode(n);
    });
  },
};
