// robots.txt of the site. Only the production build (see src/lib/indexing.ts) invites crawlers; the dev
// domain and the previews disallow everything.
//
// The texts are published under CC BY-NC-ND 3.0 (see /llms.txt): reading, citing and sharing with attribution
// are welcome, commercial use and derivative works are not. Machine-readable translation of that licence:
//   - search and AI answers (grounding, citing)  → allowed:  search=yes, ai-input=yes
//   - training of AI models (a derivative use)   → refused:  ai-train=no
// The Content-Signal line (https://contentsignals.org) declares it for every crawler; the crawlers that only
// collect training data are also blocked outright, so the refusal is enforced and not only declared.
// To change the policy, edit the two lists and SIGNALS below (and the paragraph in README.md and /llms.txt).

export const SIGNALS = "search=yes, ai-input=yes, ai-train=no";

/** Crawlers that fetch pages to answer a person's question or to build an AI search index: welcome. */
export const AI_SEARCH_CRAWLERS = [
  "OAI-SearchBot",
  "ChatGPT-User",
  "Claude-SearchBot",
  "Claude-User",
  "PerplexityBot",
  "Perplexity-User",
];

/** Crawlers (or control tokens) whose purpose is collecting training data: blocked. */
export const AI_TRAINING_CRAWLERS = [
  "GPTBot",
  "ClaudeBot",
  "CCBot",
  "Google-Extended",
  "Applebot-Extended",
  "Bytespider",
  "Meta-ExternalAgent",
];

const OFF_LIMITS = ["Disallow: /admin/", "Disallow: /api/"];
const welcome = (agents: string[]) => [
  ...agents.map((a) => `User-agent: ${a}`),
  `Content-Signal: ${SIGNALS}`,
  "Allow: /",
  ...OFF_LIMITS,
];

export interface RobotsInput {
  /** Origin of the site, e.g. https://hyperborea-labtis.org */
  site: string;
  indexable: boolean;
}

export function robotsTxt({ site, indexable }: RobotsInput): string {
  if (!indexable) return "User-agent: *\nDisallow: /\n";
  const groups = [
    [
      "# Texts under CC BY-NC-ND 3.0: crawlers may read and cite them; training AI models on them is not allowed.",
      "# Details and how to cite: /llms.txt",
      ...welcome(["*"]),
    ],
    ["# AI search and assistants: welcome, same terms.", ...welcome(AI_SEARCH_CRAWLERS)],
    [
      "# Crawlers that collect training data: blocked.",
      ...AI_TRAINING_CRAWLERS.map((a) => `User-agent: ${a}`),
      "Disallow: /",
    ],
    [`Sitemap: ${new URL("/sitemap-index.xml", site).href}`],
  ];
  return groups.map((g) => g.join("\n")).join("\n\n") + "\n";
}
