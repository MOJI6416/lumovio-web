"use client";

import { ChevronDown, Tv } from "lucide-react";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { buttonClass } from "@/components/ui/button-class";
import { EmptyState } from "@/components/ui/EmptyState";
import { IconButton } from "@/components/ui/IconButton";
import { QueryState } from "@/components/ui/QueryState";
import { useHydrated } from "@/components/title/hydrated";
import { Skeleton } from "@/components/ui/Skeleton";
import { Link, useRouter } from "@/i18n/navigation";
import { useTvs } from "./cast";

// The remote itself (the ring, its gestures, the voice) after the frame: it shows only once the TVs are known, which
// is never the page's first paint — loaded beside that request, not in the page's first load (bundle budget).
const loadRemote = () => import("./RemoteScreen").then((m) => m.Remote);
const Remote = dynamic(loadRemote, { ssr: false, loading: () => <RemoteSkeleton /> });

/**
 * The phone as the TV's remote — a screen of its own, as Apple TV's Remote: no header, tab bar or footer around it
 * (`data-own-screen`, globals.css), ⌄ goes back. Which TV and whether Lumovio is open on it; a ring in the middle —
 * a swipe is an arrow, a touch is OK, its edges are arrows too; while something plays the ring is that viewing's: its
 * progress around it, circling scrubs, its sides are −10 and +10, the middle is Play/Pause. Under it four keys: Back,
 * Home, Play/Pause (Stop while something plays) and Voice; the TV's search fills as you speak or type. On a computer
 * the keyboard is the remote too: arrows, Enter (OK) and Backspace (Back). Commands take the TV's own way (the same
 * navigation as its remote); one that didn't go is said, never lost silently.
 */
export function RemoteControl() {
  const t = useTranslations("remote");
  const tc = useTranslations("common");
  const tn = useTranslations("nav");
  const router = useRouter();
  const q = useTvs({ refetchInterval: 15_000 });
  // The header asks for the TVs too, so their list may be here before this page hydrates: until hydration ends the
  // remote draws what the server drew (the loading state), so the two match.
  const hydrated = useHydrated();
  const [chosen, setChosen] = useState<string | null>(null);
  // Fetched with the TVs, not after them.
  useEffect(() => void loadRemote(), []);
  // Back where the remote was opened from; opened by a link from elsewhere — home.
  const close = () => {
    const nav = (window as Window & { navigation?: { canGoBack?: boolean } }).navigation;
    if (nav?.canGoBack ?? window.history.length > 1) router.back();
    else router.push("/");
  };

  return (
    <div data-own-screen className="relative mx-auto flex h-dvh min-h-[36rem] w-full max-w-sm flex-col pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <h1 className="sr-only">{t("title")}</h1>
      {/* In every state — loading, no TV, a failure — the way out stays at the top. */}
      <IconButton icon={ChevronDown} label={tc("close")} variant="secondary" size="md" onClick={close} className="absolute start-0 top-[max(0.75rem,env(safe-area-inset-top))] z-1" />
      {hydrated ? (
        <QueryState query={q} error={{ title: t("loadError") }} loading={<RemoteSkeleton />} className="relative flex min-h-0 flex-1 flex-col pt-14">
          {({ devices }) => {
            if (devices.length === 0)
              return (
                <div className="my-auto">
                  <EmptyState
                    icon={Tv}
                    title={t("noTvs")}
                    action={
                      <Link href="/link" className={buttonClass("primary")}>
                        {tn("linkDevice")}
                      </Link>
                    }
                  />
                </div>
              );
            const tv = devices.find((d) => d.id === chosen) ?? devices.find((d) => d.online) ?? devices[0]!;
            return <Remote key={tv.id} devices={devices} tv={tv} onChoose={setChosen} onFailed={() => void q.refetch()} />;
          }}
        </QueryState>
      ) : (
        <div aria-busy="true" className="relative flex min-h-0 flex-1 flex-col pt-14">
          <span className="sr-only" role="status">
            {tc("loading")}
          </span>
          <RemoteSkeleton />
        </div>
      )}
    </div>
  );
}

/** The remote's layout while the TVs load: the TV's pill and line, the ring and the four keys under it. */
function RemoteSkeleton() {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <Skeleton shape="full" className="absolute inset-x-0 top-0 mx-auto h-11 w-44" />
      <Skeleton className="mx-auto h-4 w-28" />
      <div className="grid min-h-0 flex-1 place-items-center [container-type:size]">
        <Skeleton shape="full" className="aspect-square w-[min(100cqw,100cqh,21.25rem)]" />
      </div>
      <div className="grid shrink-0 grid-cols-2 gap-3">
        <Skeleton className="h-16 rounded-lg" />
        <Skeleton className="h-16 rounded-lg" />
        <Skeleton className="h-16 rounded-lg" />
        <Skeleton className="h-16 rounded-lg" />
      </div>
    </div>
  );
}
