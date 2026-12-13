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

// The link button stores what the editor types: an email address on its own is saved as [x](name@site.org),
// which the site serves as a broken page-relative link and the checks reject, so the entry cannot be
// published. The editor's screen adds mailto: only for display, so it looks right there. This adds it to the
// file on save. Returning undefined keeps the entry as typed; a preSave hook that throws blocks the save, hence the catch.
const BARE_EMAIL_LINK = /(\]\(\s*<?)([\w.%+-]+@[a-z\d-]+(?:\.[a-z\d-]+)+)(?<!\.(?:png|jpe?g|gif|webp|svg|avif|pdf))(?=>?(?:\s+"[^"\n]*")?\s*\))/gi;
const addMailto = (data) => {
  let fixed = data;
  data.forEach((value, key) => {
    if (typeof value !== "string") return;
    const next = value.replace(BARE_EMAIL_LINK, "$1mailto:$2");
    if (next !== value) fixed = fixed.set(key, next);
  });
  return fixed;
};
CMS.registerEventListener({
  name: "preSave",
  handler: ({ entry }) => {
    try {
      let fixed = entry.set("data", addMailto(entry.get("data")));
      entry.get("i18n")?.forEach((translation, locale) => {
        const data = translation.get("data");
        if (data) fixed = fixed.setIn(["i18n", locale, "data"], addMailto(data));
      });
      return fixed === entry ? undefined : fixed;
    } catch (error) {
      console.error("Email links were left as typed", error);
      return undefined;
    }
  },
});

// Image captions («Leyenda» of the image): the site shows `_text_` / `*text*` in a caption as the name of a
// work, in italics (src/plugins/figures.mjs). Sveltia's preview draws the caption as plain text, so the marks
// show up. This rewrites them as <cite> in the preview frame, with the same rule as the site: no space just
// inside the marks and no letter or digit just outside them (foto_1_b stays as it is). Only text nodes are
// touched, and they are rebuilt with textContent, so nothing typed in the caption can become HTML.
const WORK_TITLE = /(?<![\p{L}\p{N}])([_*])(?=\S)(.+?)(?<=\S)\1(?![\p{L}\p{N}])/gu;
const markCaptionWorks = (doc) => {
  for (const caption of doc.querySelectorAll("figcaption")) {
    for (const node of [...caption.childNodes]) {
      if (node.nodeType !== Node.TEXT_NODE) continue;
      const text = node.textContent ?? "";
      const matches = [...text.matchAll(WORK_TITLE)];
      if (!matches.length) continue;
      const parts = doc.createDocumentFragment();
      let last = 0;
      for (const m of matches) {
        if (m.index > last) parts.append(doc.createTextNode(text.slice(last, m.index)));
        const cite = doc.createElement("cite");
        cite.textContent = m[2];
        parts.append(cite);
        last = m.index + m[0].length;
      }
      if (last < text.length) parts.append(doc.createTextNode(text.slice(last)));
      node.replaceWith(parts);
    }
  }
};
// The preview frames come and go as the editor opens entries and the preview re-renders, so watch the page
// for frames and each frame for changes. Frames of another origin cannot be read and are skipped.
const watchedFrames = new WeakSet();
const watchFrame = (frame) => {
  let doc;
  try {
    doc = frame.contentDocument;
  } catch {
    return;
  }
  if (!doc?.documentElement || watchedFrames.has(doc)) return;
  watchedFrames.add(doc);
  markCaptionWorks(doc);
  new MutationObserver(() => markCaptionWorks(doc)).observe(doc.documentElement, { childList: true, subtree: true, characterData: true });
};
const framesWithLoad = new WeakSet();
const watchFrames = () =>
  document.querySelectorAll("iframe").forEach((frame) => {
    watchFrame(frame);
    if (framesWithLoad.has(frame)) return;
    framesWithLoad.add(frame);
    frame.addEventListener("load", () => watchFrame(frame));
  });
// (The tests load this file outside a browser, where there is no page to watch.)
if (typeof document !== "undefined") {
  new MutationObserver(watchFrames).observe(document.documentElement, { childList: true, subtree: true });
  watchFrames();
}
