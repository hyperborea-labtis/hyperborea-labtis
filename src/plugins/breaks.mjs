// Line breaks inside a paragraph (Sätteri hast plugin, Astro's Markdown processor).
//
// In the CMS, Shift+Enter breaks the line inside a paragraph, and the CMS preview shows it as a break, but
// Sveltia saves it as a bare newline, which plain Markdown renders as a space: the published page lost the
// break. Here every newline left in the text of a paragraph becomes <br> (what GitHub calls "breaks"),
// except:
//   - the newline Markdown already prints after a hard break (`\` or two spaces at the end of a line), which
//     would otherwise give a double break;
//   - code (`code`, ```fences```), and raw HTML, which the editor wrote on purpose;
//   - everything outside paragraphs (lists, headings, tables, HTML blocks).
// Runs after the sanitizer, which never sees the <br> it adds.

/** Elements whose text keeps its newlines. */
const KEEP = new Set(["code", "pre", "kbd", "samp", "script", "style"]);

/** @param {any} n */
const isBr = (n) => n?.type === "element" && n.tagName === "br";

/**
 * Text and <br> nodes for a text value, one <br> per newline.
 * @param {string} value
 * @param {boolean} afterBr the text follows a <br>: its leading newline is the one Markdown prints after it
 * @returns {any[]}
 */
const splitLines = (value, afterBr) => {
  const lead = afterBr && value.startsWith("\n") ? "\n" : "";
  const [first, ...rest] = value.slice(lead.length).split("\n");
  /** @type {any[]} */
  const out = [];
  if (lead + first) out.push({ type: "text", value: lead + first });
  for (const line of rest) {
    out.push({ type: "element", tagName: "br", properties: {}, children: [] });
    out.push({ type: "text", value: `\n${line}` });
  }
  return out;
};

/**
 * @param {any} parent
 * @param {any} ctx
 */
const breakInline = (parent, ctx) => {
  const kids = parent.children ?? [];
  kids.forEach((/** @type {any} */ n, /** @type {number} */ i) => {
    if (n.type === "text") {
      const afterBr = isBr(kids[i - 1]);
      const own = afterBr && n.value.startsWith("\n") ? n.value.slice(1) : n.value;
      if (own.includes("\n")) ctx.replaceNode(n, splitLines(n.value, afterBr));
    } else if (n.type === "element" && !KEEP.has(n.tagName)) {
      breakInline(n, ctx);
    }
  });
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
export const breaks = {
  name: "breaks",
  before(root, ctx) {
    walk(root, (n) => {
      if (n.type === "element" && n.tagName === "p") breakInline(n, ctx);
    });
  },
};
