import { sitemapApi, sitemapFiles, sitemapIndex, xmlResponse } from "@/lib/sitemap";

export const dynamic = "force-dynamic"; // SITE_URL and the API are the server's runtime settings

/** The sitemap's index: the site's pages, the trait pages, the titles', people's, series', companies' and awards' files (lib/sitemap.ts). */
export async function GET() {
  const counts = await sitemapApi<{ titles: number; people: number; hubs?: number; collections?: number; companies?: number; awards?: number }>("");
  // No index rather than one without the catalog's files: a search engine drops the files an index no longer lists.
  if (!counts) return new Response("Unavailable", { status: 503, headers: { "retry-after": "120", "cache-control": "no-store" } });
  return xmlResponse(sitemapIndex(sitemapFiles(counts)), true);
}
