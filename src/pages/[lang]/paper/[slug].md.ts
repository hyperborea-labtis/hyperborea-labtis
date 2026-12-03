// /{lang}/paper/{slug}.md: the Markdown twin of every paper that REALLY exists in that language (the untranslated
// /en and /fr copies of a Spanish text have no twin: they are noindex duplicates). See src/lib/markdown-twin.ts.
import type { APIRoute, GetStaticPaths } from "astro";
import { locales, type Locale } from "../../../i18n/config";
import { papersForLocale, paperBySlug, contentLangOf } from "../../../lib/content";
import { ISSUE_YEARS } from "../../../data/issues";
import { isoDate } from "../../../lib/scholar";
import { paperMarkdown } from "../../../lib/markdown-twin";

export const getStaticPaths = (async () => {
  const paths = [];
  for (const lang of locales) {
    for (const paper of await papersForLocale(lang)) {
      if (contentLangOf(paper) === lang) paths.push({ params: { lang, slug: paper.data.slug } });
    }
  }
  return paths;
}) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ params, site }) => {
  const lang = params.lang as Locale;
  const paper = await paperBySlug(lang, params.slug as string);
  if (!paper) return new Response("Not found", { status: 404 });
  const d = paper.data;
  const year = d.issue !== undefined ? ISSUE_YEARS[d.issue] : undefined;
  const body = paperMarkdown({
    site: site!.origin,
    lang,
    slug: d.slug,
    title: d.title,
    author: d.author,
    affiliation: d.affiliation,
    issue: d.issue,
    year,
    section: d.section,
    keywords: d.keywords,
    abstract: d.abstract,
    date: isoDate(d.publishedDate, year),
    pdf: d.pdf,
    body: paper.body ?? "",
  });
  return new Response(body, { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
};
