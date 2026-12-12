// robots.txt depends on the build: only the production build (PUBLIC_INDEXABLE=true, see
// src/lib/indexing.ts) invites crawlers; the dev domain and PR previews disallow everything.
// The rules themselves (licence → Content Signals, which AI crawlers) live in src/lib/robots.ts.
import type { APIRoute } from "astro";
import { INDEXABLE } from "../lib/indexing";
import { robotsTxt } from "../lib/robots";

export const GET: APIRoute = ({ site }) =>
  new Response(robotsTxt({ site: site!.origin, indexable: INDEXABLE }), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
