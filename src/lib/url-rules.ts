// Rules for anything that ends up in an address: redirect paths, page slugs, keyword ids and uploads.
// Pure, so `npm test`, the build scripts and the content schema share them.
import { ALL_SECTIONS } from "../data/nav.ts";

// No whitespace or control characters (a newline would start a new `_redirects` rule), and none of
// the `_redirects` syntax (`*`, `:`) or query and fragment marks.
const SEGMENT = /^[\p{L}\p{M}\p{N}_.~%'’()+,-]+$/u;

/** A path on this site that is safe to write into `_redirects` and to turn into a file in dist/. */
export function isSafePath(p: string): boolean {
  if (p === "/") return true;
  if (!p.startsWith("/")) return false;
  return p
    .slice(1)
    .replace(/\/$/, "")
    .split("/")
    .every((s) => s !== "." && s !== ".." && SEGMENT.test(s));
}

/** Fixed routes under /{lang}/ that a page with the same slug would collide with. */
const FIXED_ROUTES = new Set(["index", "actividades", "buscar", "contact", "posts-3-col", "numero", ...ALL_SECTIONS.map((s) => s.path)]);

export function isReservedPageSlug(slug: string): boolean {
  return FIXED_ROUTES.has(slug) || /^numero-\d+$/.test(slug);
}

/** One line per id that more than one keyword page would use: only one of them would be built. */
export function repeatedIds(pages: { id: string; name: string }[]): string[] {
  const names = new Map<string, string[]>();
  for (const { id, name } of pages) names.set(id, [...(names.get(id) ?? []), name]);
  return [...names].filter(([, n]) => n.length > 1).map(([id, n]) => `${id}: ${n.map((x) => `"${x}"`).join(", ")}`);
}

// Uploads are served from the same origin as /admin: anything a browser can run as a page or script
// (SVG, HTML, JS) could read the editor's token.
const UPLOAD = /\.(?:jpe?g|png|webp|gif|pdf)$/i;

export function disallowedUploads(files: string[]): string[] {
  return files.filter((f) => !/(^|\/)\.DS_Store$/.test(f) && !UPLOAD.test(f));
}
