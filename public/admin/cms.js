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
