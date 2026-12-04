"use client";

import type { CompanyPage, MediaKind, Paged, TitleSummary } from "@lumovio/contracts";
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { buttonClass } from "@/components/ui/button-class";
import { Mark } from "@/components/ui/Mark";
import { usePortalContainer } from "@/components/ui/portal";
import { Skeleton } from "@/components/ui/Skeleton";
import { Link } from "@/i18n/navigation";
import { api } from "@/lib/api";
import { regionName } from "@/lib/format";
import { tmdbImage } from "@/lib/images";
import { titleHref } from "@/lib/slug";

const POSTERS = 4;
const GAP = 8;
const EDGE = 8;

/**
 * The window of ./CompanyPeek: the company's mark and name, what it is, where from and how many titles of the kind it
 * has (as its page's header says), its four best-known titles of that kind (the profile's own grid: a kids profile
 * sees only what it may) and "Open" — its page. Under the link, above it where there is no room below; a press, Escape,
 * a scroll and leaving it close it. Without its titles (none of the kind, an error) it is the header and "Open".
 */
export function CompanyPeekCard({
  anchor,
  code,
  kind,
  href,
  onEnter,
  onLeave,
  onClose,
}: {
  anchor: RefObject<HTMLAnchorElement | null>;
  code: string;
  kind: MediaKind;
  href: string;
  onEnter: () => void;
  onLeave: () => void;
  onClose: () => void;
}) {
  const locale = useLocale();
  const t = useTranslations("company");
  const th = useTranslations("hub");
  const tc = useTranslations("common");
  const container = usePortalContainer();
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const company = useQuery({
    queryKey: ["company", code, locale],
    queryFn: () => api<CompanyPage>(`/api/catalog/company/${code}`),
    staleTime: 60 * 60_000,
  });
  const titles = useQuery({
    queryKey: ["company-titles", code, kind, locale],
    queryFn: () => api<Paged<TitleSummary>>(`/api/catalog/discover?kind=${kind}&sort=popularity&company=${code}&page=1`),
    staleTime: 5 * 60_000,
  });

  // Measured before it is painted, then placed; again when its rows arrive (the height changes).
  // biome-ignore lint/correctness/useExhaustiveDependencies: placed again as the data's states change
  useLayoutEffect(() => {
    const a = anchor.current?.getBoundingClientRect();
    const b = box.current?.getBoundingClientRect();
    if (!a || !b) return;
    const left = Math.min(Math.max(a.left, EDGE), Math.max(EDGE, window.innerWidth - b.width - EDGE));
    const below = a.bottom + GAP;
    const above = a.top - GAP - b.height;
    setPos({ left, top: below + b.height > window.innerHeight - EDGE && above >= EDGE ? above : below });
  }, [company.status, titles.status]);

  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const shut = () => close.current();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") shut();
    };
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", shut, true);
    window.addEventListener("resize", shut);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", shut, true);
      window.removeEventListener("resize", shut);
    };
  }, []);

  const c = company.data;
  const n = c?.titles[kind] ?? 0;
  const role = c ? (c.roles.length > 1 ? t("both") : c.roles[0] === "network" ? t("network") : t("studio")) : null;
  const facts = c ? [role, c.country ? regionName(c.country, locale) : null, n > 0 ? th("count", { section: kind, count: n }) : null].filter(Boolean).join(" · ") : null;
  const list = titles.data?.results.filter((x) => x.posterPath).slice(0, POSTERS);

  return createPortal(
    <div
      ref={box}
      onPointerEnter={onEnter}
      onPointerLeave={onLeave}
      style={pos ?? { left: 0, top: 0, visibility: "hidden" }}
      className="fixed z-popover flex w-90 max-w-[calc(100vw-1rem)] flex-col gap-4 material rounded-lg p-4 text-text-1 transition-opacity duration-base ease-base starting:opacity-0"
    >
      <div className="flex min-h-12 items-center gap-3">
        {c && <Mark logoPath={c.logoPath} logoTone={c.logoTone} name={c.localName ?? c.name} size="md" decorative className="shrink-0" />}
        <div className="flex min-w-0 flex-col">
          {c ? <p className="truncate text-body font-semibold">{c.localName ?? c.name}</p> : <Skeleton className="h-5 w-40" />}
          {c ? <p className="truncate text-caption text-text-2">{facts}</p> : <Skeleton className="mt-1 h-4 w-28" />}
        </div>
      </div>
      {!titles.isError && (!list || list.length > 0) && (
        <div className="grid grid-cols-4 gap-2">
          {list
            ? list.map((x) => (
                <Link key={x.id} href={titleHref(x)} className="group block overflow-hidden rounded-sm">
                  {/* biome-ignore lint/performance/noImgElement: a poster of the size its address names, no optimisation to gain */}
                  <img
                    src={tmdbImage(x.posterPath, "w185") ?? undefined}
                    alt={x.title}
                    decoding="async"
                    className="aspect-2/3 w-full bg-surface-2 object-cover opacity-90 transition-opacity duration-fast ease-fast group-hover:opacity-100"
                  />
                </Link>
              ))
            : Array.from({ length: POSTERS }, (_, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
                <Skeleton key={i} className="aspect-2/3 w-full" />
              ))}
        </div>
      )}
      <div className="flex justify-end">
        <Link href={href} className={buttonClass("secondary", "sm")}>
          {tc("open")}
        </Link>
      </div>
    </div>,
    container ?? document.body,
  );
}
