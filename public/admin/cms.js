// Sveltia CMS customizations. Loaded by admin/index.html right after the CMS script, from this origin:
// the /admin CSP (public/_headers) allows script-src 'self' but no inline script.

// The entry preview uses the site's reading styles (separators, image captions, quotes…), so editors
// see roughly how the text will look once published.
CMS.registerPreviewStyle("/admin/preview.css");

// «Espacio»: extra vertical space between paragraphs. Markdown drops empty paragraphs (pressing Enter
// several times leaves no gap), so this toolbar button saves a <br> on a line of its own, which the
// site keeps (src/plugins/sanitize.mjs allows it). Shift+Enter is still the line break inside a paragraph.
CMS.registerEditorComponent({
  id: "space",
  label: "Espacio",
  icon: "space_bar",
  trigger: "button",
  fields: [],
  pattern: /^<br\s*\/?>$/im,
  fromBlock: () => ({}),
  toBlock: () => "<br>",
  toPreview: () => "<br>",
});

// «Alinear a la derecha» and «Centrar»: Markdown has no syntax for alignment and Sveltia has no alignment
// button, so each toolbar button inserts a block with its own text box (Markdown inside: _italics_,
// Shift+Enter line breaks), saved as a <div class="text-align-right|center"> that the site styles
// (src/styles/hyperborea.css). The blank lines inside the div make the text Markdown again instead of raw
// HTML. Typical use: an epigraph (right), a title or a dedication (center).

// The preview needs HTML, not the Markdown of the text box: a small converter for what that box offers
// (bold, italic, links, Shift+Enter line breaks, blank line = new paragraph). Everything is escaped first.
const escapeHtml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const inlineMarks = (s) =>
  s
    .replace(/\*\*(.+?)\*\*|__(.+?)__/g, (_, a, b) => `<strong>${a ?? b}</strong>`)
    .replace(/(^|[^\w\\])_(.+?)_(?![\w])|\*(.+?)\*/g, (_m, pre, a, b) => (b !== undefined ? `<em>${b}</em>` : `${pre}<em>${a}</em>`));
const markdownToPreviewHtml = (md) => {
  const links = [];
  const text = escapeHtml(md.replace(/\r\n?/g, "\n").trim()).replace(/\[([^\]]+)\]\(((?:https?:|mailto:|\/|#)[^)\s]*)\)/g, (_, label, href) => {
    links.push(`<a href="${href}">${inlineMarks(label)}</a>`);
    return `\u0000${links.length - 1}\u0000`;
  });
  return text
    .split(/\n{2,}/)
    .map((para) => `<p>${inlineMarks(para).replace(/\n/g, "<br>").replace(/\\([\\`*_{}[\]()#+\-.!])/g, "$1")}</p>`)
    .join("")
    .replace(/\u0000(\d+)\u0000/g, (_, i) => links[Number(i)]);
};

const alignmentComponent = (id, label, icon, side) => {
  const open = `<div class="text-align-${side}">`;
  return {
    id,
    label,
    icon,
    trigger: "button",
    fields: [{ name: "text", label: "Texto", widget: "markdown", modes: ["rich_text"], buttons: ["bold", "italic", "link"], editor_components: [] }],
    pattern: new RegExp(`^<div class="text-align-${side}">\\r?\\n\\r?\\n([\\s\\S]*?)\\r?\\n\\r?\\n<\\/div>$`, "m"),
    fromBlock: (match) => ({ text: match[1] }),
    toBlock: (obj) => `${open}\n\n${(obj.text ?? "").trim()}\n\n</div>`,
    toPreview: (obj) => `${open}${markdownToPreviewHtml(obj.text ?? "")}</div>`,
  };
};
CMS.registerEditorComponent(alignmentComponent("align-right", "Alinear a la derecha", "format_align_right", "right"));
CMS.registerEditorComponent(alignmentComponent("align-center", "Centrar", "format_align_center", "center"));
