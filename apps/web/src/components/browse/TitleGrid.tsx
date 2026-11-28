"use client";

import type { Paged, TitleSummary } from "@lumovio/contracts";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useMemo } from "react";
import { GRID_COLS } from "@/components/media/card-sizes";
import { PosterCard } from "@/components/media/PosterCard";
import { cn } from "@/components/ui/cn";
import { LoadMore } from "@/components/ui/LoadMore";
import { api } from "@/lib/api";

/**
 * A grid of a fixed catalog query with «Show more» (a company's films or series): the first page comes from the
 * server (a search engine reads it), the next ones by the button; a failed next page says so at the button.
 */
export function TitleGrid({ query, initial }: { query: string; initial: Paged<TitleSummary> }) {
  const locale = useLocale();
  const q = useInfiniteQuery({
    queryKey: ["discover", query, locale],
    queryFn: ({ pageParam }) => api<Paged<TitleSummary>>(`/api/catalog/discover?${query}&page=${pageParam}`),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page < last.totalPages ? last.page + 1 : undefined),
    initialData: { pages: [initial], pageParams: [1] },
    staleTime: 5 * 60_000,
  });
  const items = useMemo(() => {
    const seen = new Set<string>();
    return (q.data?.pages ?? []).flatMap((p) => p.results).filter((r) => !seen.has(r.id) && Boolean(seen.add(r.id)));
  }, [q.data]);
  return (
    <>
      <div className={cn("grid gap-x-2 gap-y-6 md:gap-x-3 xl:gap-x-4", GRID_COLS.poster)}>
        {items.map((t, i) => (
          <PosterCard key={t.id} title={t} priority={i < 6} />
        ))}
      </div>
      <LoadMore className="mt-8" onMore={() => void q.fetchNextPage()} loading={q.isFetchingNextPage} failed={q.isFetchNextPageError} hasMore={q.hasNextPage} />
    </>
  );
}
