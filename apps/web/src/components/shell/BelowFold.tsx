import { headers } from "next/headers";
import { userAgent } from "next/server";
import { type ReactNode, Suspense } from "react";

/**
 * What lies under a page's first screen. React sends a large boundary's markup apart, after the instruction that shows
 * the part above it, so on a slow connection the first screen appears once the top of the document has arrived rather
 * than once all of it has (a home page's shelves are most of its HTML); its own part follows a moment later. Until then
 * its place holds the window's height, so the footer stays out of view and nothing on screen moves when it comes. A
 * robot gets it in place, with the rest of the page (BootBoundary).
 */
export async function BelowFold({ children }: { children: ReactNode }) {
  if (userAgent({ headers: await headers() }).isBot) return children;
  return <Suspense fallback={<div aria-hidden className="min-h-dvh" />}>{children}</Suspense>;
}
