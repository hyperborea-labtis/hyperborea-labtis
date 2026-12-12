// Markdown twin of a paper: /{lang}/paper/{slug}.md, the same text as the HTML page in the plain format
// language models and other automatic readers handle best (https://llmstxt.org). It is built from the paper's own
// source (front matter + Markdown body), so it never goes stale. The HTML page announces it with
// <link rel="alternate" type="text/markdown">; the canonical page for search engines stays the HTML one.

import { JOURNAL } from "../data/journal.ts";

/** Root-relative links, images and raw-HTML href/src become absolute: the file is read away from the site. */
export function absolutizeLinks(markdown: string, site: string): string {
  const origin = new URL(site).origin;
  return markdown.replace(/\]\(\/(?!\/)/g, `](${origin}/`).replace(/\b(href|src)="\/(?!\/)/g, `$1="${origin}/`);
}

export interface PaperMarkdownInput {
  /** Origin of the site, e.g. https://hyperborea-labtis.org */
  site: string;
  lang: string;
  slug: string;
  title: string;
  author?: string;
  affiliation?: string;
  issue?: number;
  year?: number;
  section?: string;
  keywords?: string[];
  abstract?: string;
  /** ISO date (YYYY-MM-DD). */
  date?: string;
  /** Site-relative path of the PDF. */
  pdf?: string;
  /** Markdown body of the paper, as written in the CMS. */
  body: string;
}

const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();
/** A JSON string is a valid YAML double-quoted scalar, so quotes and accents never break the front matter. */
const q = (s: string) => JSON.stringify(oneLine(s));

export function paperMarkdown(p: PaperMarkdownInput): string {
  const abs = (path: string) => new URL(path, p.site).href;
  const front: string[] = [
    `title: ${q(p.title)}`,
    ...(p.author ? [`author: ${q(p.author)}`] : []),
    ...(p.affiliation ? [`affiliation: ${q(p.affiliation)}`] : []),
    `journal: ${q(JOURNAL.name)}`,
    `issn: ${q(JOURNAL.issn)}`,
    ...(p.issue !== undefined ? [`issue: ${p.issue}`] : []),
    ...(p.year !== undefined ? [`year: ${p.year}`] : []),
    ...(p.date ? [`date: ${q(p.date)}`] : []),
    ...(p.section ? [`section: ${q(p.section)}`] : []),
    ...(p.keywords?.length ? ["keywords:", ...p.keywords.map((k) => `  - ${q(k)}`)] : []),
    ...(p.abstract ? [`abstract: ${q(p.abstract)}`] : []),
    `language: ${q(p.lang)}`,
    `url: ${q(abs(`/${p.lang}/paper/${p.slug}`))}`,
    ...(p.pdf ? [`pdf: ${q(abs(p.pdf))}`] : []),
    `license: ${q(JOURNAL.license)}`,
  ];
  const body = absolutizeLinks(p.body, p.site).trim();
  return `---\n${front.join("\n")}\n---\n\n# ${oneLine(p.title)}\n\n${body}\n`;
}
