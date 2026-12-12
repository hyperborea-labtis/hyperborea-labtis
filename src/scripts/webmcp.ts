// Offers the site's read-only tools to AI agents running in the reader's browser (WebMCP).
// Logic and rationale: src/lib/webmcp.ts. Does nothing in a browser without WebMCP; Pagefind is loaded only
// when a tool is called, so reading a page costs no extra request.
import { markdownTool, registerSiteTools, searchTool, type Host, type PagefindApi } from "../lib/webmcp";

let pagefind: PagefindApi | null | undefined;
async function loadPagefind(): Promise<PagefindApi | null> {
  if (pagefind !== undefined) return pagefind;
  try {
    const url = "/pagefind/pagefind.js";
    pagefind = (await import(/* @vite-ignore */ url)) as PagefindApi;
  } catch {
    pagefind = null;
  }
  return pagefind;
}

const lang = document.documentElement.lang || "es";
void registerSiteTools({ document, navigator } as unknown as Host, [
  searchTool(loadPagefind, location.origin),
  markdownTool((url) => fetch(url), lang, location.origin),
]);
