import { awardEntries, collectionEntries, companyEntries, hubEntries, pageEntries, personEntries, sitemapApi, titleEntries, urlset, xmlResponse } from "@/lib/sitemap";

export const dynamic = "force-dynamic"; // SITE_URL and the API are the server's runtime settings

/** One file of the sitemap: `pages.xml`, `titles-<n>.xml`, `people-<n>.xml`, `hubs-<n>.xml`, `collections-<n>.xml`, `companies-<n>.xml` or `awards-<n>.xml`. */
export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  if (file === "pages.xml") return xmlResponse(urlset(pageEntries()), true);
  const own = /^(hubs|collections|companies|awards)-([1-9][0-9]{0,3})[.]xml$/.exec(file);
  if (own) {
    const list = await sitemapApi<{
      hubs?: string[];
      collections?: { code: string; name: string; langs: string[]; names?: Record<string, string> }[];
      companies?: { code: string; name: string }[];
      awards?: { code: string; names: Record<string, string>; year?: number }[];
    }>(`/pages/${own[1]}/${own[2]}`);
    if (!list) return new Response("Unavailable", { status: 503, headers: { "retry-after": "300" } });
    const entries =
      own[1] === "hubs"
        ? hubEntries(list.hubs ?? [])
        : own[1] === "collections"
          ? collectionEntries(list.collections ?? [])
          : own[1] === "awards"
            ? awardEntries(list.awards ?? [])
            : companyEntries(list.companies ?? []);
    return xmlResponse(urlset(entries), true);
  }
  const m = /^(titles|people)-([1-9]\d{0,4})\.xml$/.exec(file);
  if (!m) return new Response("Not found", { status: 404 });
  if (m[1] === "titles") {
    const list = await sitemapApi<{ titles: Parameters<typeof titleEntries>[0] }>(`/titles/${m[2]}`);
    if (!list) return new Response("Unavailable", { status: 503, headers: { "retry-after": "300" } });
    return xmlResponse(urlset(titleEntries(list.titles)), true);
  }
  const list = await sitemapApi<{ people: Parameters<typeof personEntries>[0] }>(`/people/${m[2]}`);
  if (!list) return new Response("Unavailable", { status: 503, headers: { "retry-after": "300" } });
  return xmlResponse(urlset(personEntries(list.people)), true);
}
