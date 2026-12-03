export const dynamic = "force-dynamic"; // the API is the server's runtime setting

const INTERNAL = process.env.API_INTERNAL_URL ?? process.env.API_PROXY_TARGET ?? "http://127.0.0.1:4000";

/**
 * IndexNow's key file: the API tells Bing and Yandex of changed pages with this key, and they read it here to know the
 * site is the one telling. The key is the API's.
 */
export async function GET() {
  try {
    const res = await fetch(`${INTERNAL}/api/v2/indexnow-key`, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
    if (res.ok) return new Response(await res.text(), { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=86400" } });
  } catch {
    // No key while the API doesn't answer: a reader asks again later.
  }
  return new Response("", { status: 503, headers: { "cache-control": "no-store" } });
}
