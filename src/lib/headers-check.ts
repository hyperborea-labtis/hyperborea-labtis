// What the HTTP response headers of the live (or locally served) site must look like.
// scripts/check-headers.mjs fetches a few key URLs and feeds the headers here; the tests pin the rules.
// Header names are lower case. When Cloudflare merges several rules that set the same header it joins the
// values with ", ", so a response can carry two Content-Security-Policy values (both are enforced).

import { cspProblems } from "./csp.ts";

export type HeaderKind = "page" | "admin" | "immutable" | "markdown";
type Headers = Record<string, string | undefined>;

// A CSP has no commas inside, so the joined value splits cleanly.
const policies = (value: string | undefined) =>
  (value ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
const restricts = (policy: string) => /\b(script-src|default-src)\b/.test(policy);

export function liveHeaderProblems(kind: HeaderKind, h: Headers): string[] {
  const p: string[] = [];
  const need = (name: string) => {
    if (!h[name]) p.push(`${name} is missing`);
    return h[name] ?? "";
  };

  if (kind === "immutable") {
    const cc = need("cache-control");
    const age = Number(/max-age=(\d+)/.exec(cc)?.[1] ?? 0);
    if (!/\bimmutable\b/.test(cc) || age < 31536000)
      p.push(`cache-control must be a year and immutable for hashed files (got "${cc}")`);
    return p;
  }

  if (kind === "markdown") {
    if (!/^text\/markdown\b/i.test(need("content-type")))
      p.push(`content-type must be text/markdown for a Markdown twin (got "${h["content-type"]}")`);
    if (!/\bnoindex\b/i.test(need("x-robots-tag")))
      p.push("x-robots-tag must say noindex on a Markdown twin (the HTML page is the canonical one)");
    if ((h["x-content-type-options"] ?? "").toLowerCase() !== "nosniff")
      p.push("x-content-type-options must be nosniff");
    return p;
  }

  const csp = need("content-security-policy");
  const list = policies(csp);

  if (kind === "admin") {
    if (!/\bno-store\b/.test(need("cache-control"))) p.push("cache-control must be no-store on /admin");
    if (!/\bnoindex\b/i.test(need("x-robots-tag"))) p.push("x-robots-tag must say noindex on /admin");
    if (!/unpkg\.com/.test(csp)) p.push("the CMS policy must allow its script from unpkg.com");
    if (!/(^|;\s*)frame-src [^;]*\bblob:/.test(csp))
      p.push("the CMS policy must allow frame-src blob: (the entry preview is a blob: iframe)");
    if (/'wasm-unsafe-eval'|'sha(256|384|512)-/.test(csp))
      p.push("the page policy (hashes, wasm-unsafe-eval) leaked into /admin: it is meant for /es /en /fr only");
    for (const policy of list.filter(restricts))
      for (const m of cspProblems(policy, { allowInlineStyle: true })) p.push(`/admin policy: ${m}`);
    return p;
  }

  // page
  const ancestors = list.some((x) => /(^|;\s*)frame-ancestors 'none'/.test(x));
  if (!ancestors) p.push("content-security-policy must carry frame-ancestors 'none'");
  const main = list.find(restricts);
  if (!main) p.push("content-security-policy has no script-src/default-src (only frame-ancestors?)");
  else for (const m of cspProblems(main)) p.push(`content-security-policy: ${m}`);

  const hsts = need("strict-transport-security");
  if (hsts) {
    if (Number(/max-age=(\d+)/.exec(hsts)?.[1] ?? 0) < 31536000)
      p.push("strict-transport-security: max-age must be at least a year (31536000)");
    if (!/includeSubDomains/i.test(hsts)) p.push("strict-transport-security: includeSubDomains is missing");
    if (/preload/i.test(hsts)) p.push("strict-transport-security: preload is not wanted yet (hard to undo)");
  }
  if (need("x-content-type-options").toLowerCase() !== "nosniff") p.push("x-content-type-options must be nosniff");
  if (need("x-frame-options").toUpperCase() !== "DENY") p.push("x-frame-options must be DENY");
  need("referrer-policy");
  need("cross-origin-opener-policy");
  const pp = need("permissions-policy");
  if (pp)
    for (const f of ["camera=()", "microphone=()", "browsing-topics=()"])
      if (!pp.includes(f)) p.push(`permissions-policy must contain ${f}`);
  return p;
}

/**
 * The home pages (/es, /en, /fr) advertise where agents can find things, as RFC 8288 Link headers set in
 * public/_headers: the sitemap, /llms.txt, the licence and the feed of the page's own language.
 */
export function homeLinkProblems(lang: string, h: Headers): string[] {
  const link = h["link"];
  if (!link) return ["link is missing (RFC 8288 discovery headers, see public/_headers)"];
  const p: string[] = [];
  const has = (rel: string, target: string) =>
    new RegExp(`<${target.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}>[^,]*rel="${rel}"`).test(link);
  if (!has("sitemap", "/sitemap-index.xml")) p.push('link must carry </sitemap-index.xml>; rel="sitemap"');
  if (!has("describedby", "/llms.txt")) p.push('link must carry </llms.txt>; rel="describedby"');
  if (!has("license", "https://creativecommons.org/licenses/by-nc-nd/3.0/"))
    p.push('link must carry the CC BY-NC-ND 3.0 licence with rel="license"');
  if (!has("alternate", `/${lang}/rss.xml`))
    p.push(`link must carry </${lang}/rss.xml>; rel="alternate" (the feed of this language)`);
  return p;
}
