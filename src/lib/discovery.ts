// Discovery for agents: the RFC 8288 Link header of the home pages (/es, /en, /fr). It says where the sitemap,
// the llms.txt summary, the licence and the feed of the page's own language are, so an agent that fetches a
// home page finds the rest without guessing. scripts/build-headers.mjs writes it into dist/_headers inside the
// same rule as the page policy (two rules for the same path do not merge: the later one replaces the first).
// src/lib/headers-check.ts (homeLinkProblems) checks the live response against the same expectations.

export const LICENSE_URL = "https://creativecommons.org/licenses/by-nc-nd/3.0/";

export function homeLinkHeader(lang: string): string {
  return [
    `</sitemap-index.xml>; rel="sitemap"; type="application/xml"`,
    `</llms.txt>; rel="describedby"; type="text/plain"`,
    `<${LICENSE_URL}>; rel="license"`,
    `</${lang}/rss.xml>; rel="alternate"; type="application/rss+xml"; title="RSS"`,
  ].join(", ");
}

/** `_headers` lines per home path, ready for languageRules(csp, extra). */
export function homeDiscoveryHeaders(): Record<string, string[]> {
  return Object.fromEntries(["es", "en", "fr"].map((l) => [`/${l}`, [`Link: ${homeLinkHeader(l)}`]]));
}
