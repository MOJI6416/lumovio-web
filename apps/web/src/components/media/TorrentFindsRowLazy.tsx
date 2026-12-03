"use client";

import { lazy, Suspense } from "react";

// Only a signed-in profile with a TorrServer sees this shelf, and only after this device has asked: its code (the media
// servers' clients, the release-name reader) is a chunk of its own, not in every visitor's first load of the home page.
const TorrentFindsRow = lazy(() => import("./TorrentFindsRow").then((m) => ({ default: m.TorrentFindsRow })));

/** The home page's "From your lists — on your TorrServer", loaded only where it may be shown. */
export function TorrentFindsRowLazy() {
  return (
    <Suspense fallback={null}>
      <TorrentFindsRow />
    </Suspense>
  );
}
