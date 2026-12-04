"use client";

import { Bookmark, BookmarkCheck, CalendarClock, Check, ChevronDown, CircleAlert, Clapperboard, Ellipsis, Info, Magnet, Play, Plus, RefreshCw, Search, Server, Tv } from "lucide-react";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { usePersonalActions } from "@/components/media/usePersonalActions";
import { useSession } from "@/components/providers/Providers";
import { GuestGate, takeGuestIntent } from "@/components/shell/GuestGate";
import { copyMarks, QualityBadges, QualityLine, resolutionBesideMarks, SLOT, Slotted } from "@/components/sources/QualityBadges";
import { Button, buttonClass } from "@/components/ui/Button";
import { GLASS } from "@/components/ui/button-class";
import { cn } from "@/components/ui/cn";
import { IconButton } from "@/components/ui/IconButton";
import { Link as ActionLink, linkClass } from "@/components/ui/Link";
import { lazyControl, useLazySwap, useStandIn } from "@/components/ui/lazy-swap";
import { CastButton } from "@/components/tv/CastButton";
import { Skeleton } from "@/components/ui/Skeleton";
import { toast } from "@/components/ui/Toast";
import { useTitleAvailability } from "@/hooks/useAvailability";
import { Link } from "@/i18n/navigation";
import { api } from "@/lib/api";
import { tmdbImage } from "@/lib/images";
import { orderedSources } from "@/lib/media/source-order";
import { seasonCopies } from "@/lib/media/packs";
import { titleCopies } from "@/lib/watch-state";
import { useChosenSeason } from "./chosen-season";
import { AddToCalendar } from "./AddToCalendar";
import { isOngoing, notOutYet, resumable, sourcesHref, startEpisode, type TitleCore, utcToday, startHref } from "./core";
import { heroPlan, type Primary, type Summary, type TorrentState } from "./hero-plan";
import { setRateOpen } from "./rate-open";
import { scrollToSection } from "./section-link";
import { type ServiceOffer, serviceOf, serviceOffers } from "./services";
import type { CopyFace } from "./CopyProbe";
import type { ProbeResult } from "./TorrentProbe";
import { TrailerDialog } from "./TrailerDialog";
import { useUpcomingCopy } from "./upcoming-copy";
import { memoryId } from "@/lib/title-memory";

// The rarely opened parts load when they are approached (ui/lazy-swap) or opened; the search for a release only where
// it runs.
const moreModule = lazyControl(() => import("./TitleMore"));
const TorrentProbe = dynamic(() => import("./TorrentProbe").then((m) => m.TorrentProbe), { ssr: false });
const CopyProbe = dynamic(() => import("./CopyProbe").then((m) => m.CopyProbe), { ssr: false });

/**
 * The title hero's actions: one main button
 * — "Continue", "Watch" (own copy, or the recommended TorrServer release), the trailer, or none (then "Watchlist" is
 * the main one); beside it two circles: "Watchlist" (+, ✓ when on) and "More" with the rest (Favourites, Watched,
 * Not interested, Add to list…, new-episode alerts, Share, the picture). Under them one line of where it plays from,
 * with the way down to "Where to watch". The same row on a phone, the main button taking the width the circles leave.
 * The rating isn't here: it stands with the ratings (./YourRating).
 */
export function TitleActions({ title: d }: { title: TitleCore }) {
  const t = useTranslations("titlePage");
  const tc = useTranslations("card");
  const tr = useTranslations("rows");
  const tm = useTranslations("common");
  const { me } = useSession();
  const kids = Boolean(me?.activeProfile?.isKids);
  const actions = usePersonalActions(d);
  const { state, signedIn } = actions;
  // The season picked in "Episodes", else the one the profile is in: its copies count and "Watch" starts it (./chosen-season).
  const chosen = useChosenSeason(d.id);
  const ep = d.kind === "tv" ? startEpisode(d, state?.progress, chosen) : null;
  const holds = seasonCopies(ep?.season);
  const avail = useTitleAvailability(d.id, holds);
  // A TorrServer copy's marks and audio by its release name, from its own chunk (./CopyProbe).
  const [copyFace, setCopyFace] = useState<CopyFace | null>(null);
  const onCopyFace = useCallback((f: CopyFace) => setCopyFace(f), []);
  const [trailerOpen, setTrailerOpen] = useState(false);
  const [probe, setProbe] = useState<ProbeResult | null>(null);
  const [playing, setPlaying] = useState(false);

  const moreLight = useRef<HTMLButtonElement>(null);
  const more = useLazySwap(moreModule, moreLight);
  const moreIn = useStandIn(more);

  // What a guest pressed before signing in is done once they are back (GuestGate), with the usual toast and Undo.
  const tg = useTranslations("shell.gate");
  const replayed = useRef(false);
  useEffect(() => {
    if (!signedIn || state === undefined || replayed.current) return;
    replayed.current = true;
    const action = takeGuestIntent(memoryId(d));
    if (!action || actions.replay(action)) return;
    if (action === "rate") setRateOpen(d.id);
    else if (action === "follow" && isOngoing(d)) {
      void api("/api/follow", { method: "POST", json: { titleId: d.id, on: true } }).then(
        () => toast.success(tg("doneFollow")),
        () => toast.error(t("followFailed")),
      );
    }
  });

  // The profile's TorrServer: searched by this device when it may (./TorrentProbe), else found on the sources screen.
  const sources = avail.data?.sources ?? [];
  const auto = !kids && signedIn ? sources.find((s) => s.kind === "torrserver" && s.autoSearch && s.status !== "unreachable" && s.status !== "unauthorized") : undefined;
  const manual = !kids && signedIn ? sources.find((s) => s.kind === "torrserver" && s.status !== "unreachable" && s.status !== "unauthorized") : undefined;
  const today = utcToday();
  // Not out yet: nothing to search; its date is the line under the actions.
  const notOut = notOutYet(d, today);
  const out = !notOut && (!d.releaseDate || d.releaseDate <= today);
  const probing = Boolean(auto && out && avail.state.kind !== "playable" && avail.state.kind !== "loading");
  const torrent: TorrentState = probing
    ? (probe?.state ?? { state: "searching", name: auto!.name })
    : manual && out && avail.state.kind !== "playable"
      ? { state: "manual", name: manual.name }
      : { state: "none" };
  const onProbe = useCallback((r: ProbeResult) => setProbe(r), []);
  // A search's first seconds hold the main button as "Checking…" (./hero-plan): most searches answer by then.
  const searching = torrent.state === "searching";
  const [searchHeld, setSearchHeld] = useState(true);
  useEffect(() => {
    if (!searching) return;
    setSearchHeld(true);
    const timer = setTimeout(() => setSearchHeld(false), SEARCH_HOLD_MS);
    return () => clearTimeout(timer);
  }, [searching]);

  // The copy the hero starts. TorrServer copies are ordered by their release names only in ./CopyProbe's chunk (the release
  // names' reading stays out of the first load): until it answers, the light order of the servers' own data.
  const copies = avail.data ? titleCopies(avail.data, holds) : null;
  const languages = me?.activeProfile?.audioLanguages ?? [];
  const studios = me?.activeProfile?.voiceStudios ?? [];
  const named = copies && copyFace && copies.servers.some((s) => s.connectionId === copyFace.copy.connectionId && s.externalId === copyFace.copy.externalId) ? copyFace.copy : undefined;
  const first = named ?? (copies ? orderedSources(copies, undefined, languages, studios)[0]?.server : undefined);
  const offers = (d.watchProviders?.providers ?? []).filter((p) => p.kind === "flatrate" || p.kind === "free" || p.kind === "ads");
  // A service once, its plan with ads folded in ("Netflix", not "Netflix, Netflix Standard with Ads").
  const offerNames = [...new Set((offers.length ? offers : (d.watchProviders?.providers ?? [])).map((p) => serviceOf(p.name).name))].slice(0, 3);
  // The same services with their logos, for the pill that says only where it streams.
  const offerRows = serviceOffers(d.watchProviders?.providers ?? [], offers.length ? ["flatrate", "free", "ads"] : ["rent", "buy"]);
  const p = state?.progress;
  const plan = heroPlan({
    signedIn,
    kids,
    watch: avail.state,
    // "Continue" only for the season the profile is in: another one picked starts from its first episode.
    resume: resumable(p) && (!ep || p?.season === ep.season),
    copy:
      first && avail.state.kind === "playable"
        ? first.kind === "torrserver"
          ? {
              // A TorrServer copy as a found release is said: its release name's marks and what is heard.
              server: first.connectionName,
              resolution: null,
              marks: copyFace?.marks ?? [],
              heard: copyFace?.heard ?? null,
              torrServer: true,
              others: avail.state.copies - 1,
            }
          : {
              server: first.connectionName,
              resolution: first.quality?.resolution ?? null,
              // Its marks by its server's data.
              marks: first.quality ? copyMarks(first.quality) : [],
              others: avail.state.copies - 1,
            }
        : null,
    torrent,
    searchHeld,
    trailer: Boolean(d.trailer),
    offers: offerNames,
    notOut,
  });

  const playHref = startHref(d, p, chosen);
  // Under "Continue": the episode and the time left; under a series' "Watch": the episode it starts.
  const left = p?.durationSec ? Math.max(0, p.durationSec - p.positionSec) : null;
  const leftText = left === null ? null : left < 60 ? tc("leftUnderMinute") : tr("timeLeft", { time: tm("minutes", { count: Math.round(left / 60) }) });
  const sub =
    plan.primary?.kind === "resume"
      ? [ep ? tc("episode", ep) : null, leftText].filter(Boolean).join(" · ")
      : (plan.primary?.kind === "watch" || plan.primary?.kind === "watchRelease") && ep
        ? tc("episode", ep)
        : null;

  const playRelease = async () => {
    if (!probe?.play) return;
    setPlaying(true);
    // On success the player opens; a failure is said in a toast and the button is back (./TorrentProbe).
    if (!(await probe.play())) setPlaying(false);
  };

  const inWatchlist = actions.inWatchlist;
  // No main button: "Watchlist" is the main one.
  const watchlistMain = plan.primary === null;
  const toggleWatchlist = () => void actions.setWatchlist(!inWatchlist);
  const watchlist = watchlistMain ? (
    <Button size="lg" aria-pressed={signedIn ? inWatchlist : undefined} disabled={actions.busy === "wl"} onClick={toggleWatchlist} className="max-md:flex-1 md:min-w-48">
      {inWatchlist ? <BookmarkCheck aria-hidden className="fill-current [&>path:last-child]:text-bg" /> : <Bookmark aria-hidden />}
      {t("watchlist")}
    </Button>
  ) : (
    // The label stays "Watchlist"; on is the check (aria-pressed), off the plus.
    <IconButton
      icon={inWatchlist ? Check : Plus}
      variant="secondary"
      size="lg"
      label={t("watchlist")}
      aria-pressed={signedIn ? inWatchlist : undefined}
      disabled={actions.busy === "wl"}
      onClick={toggleWatchlist}
    />
  );

  const moreLabel = t("more");

  return (
    <div>
      <div className="flex items-start gap-3">
        {plan.primary && (
          <div className="flex min-w-0 flex-col gap-1.5 max-md:flex-1">
            <PrimaryButton primary={plan.primary} href={playHref} busy={playing} onTrailer={() => setTrailerOpen(true)} onRelease={() => void playRelease()} />
            {sub && <p className="text-body-s text-text-2 tabular-nums max-md:text-center">{sub}</p>}
          </div>
        )}
        {/* "Watch on TV": what "Continue" / "Watch" would start, on a TV of the account with Lumovio open. */}
        {(plan.primary?.kind === "resume" || plan.primary?.kind === "watch") && (
          <CastButton
            titleId={d.code ?? d.id}
            resume
            target={() => ({ titleId: d.code ?? d.id, season: ep?.season ?? null, episode: ep?.episode ?? null, title: d.title, subtitle: ep ? tc("episode", ep) : d.year ? String(d.year) : null })}
          />
        )}
        {watchlist}
        {moreIn.full ? (
          <moreIn.full.TitleMore title={d} initialOpen={more.start.open} focusTrigger={more.start.focus} label={moreLabel} />
        ) : (
          <IconButton ref={moreLight} icon={Ellipsis} variant="secondary" size="lg" label={moreLabel} aria-haspopup="menu" aria-expanded={false} {...moreIn.handlers} />
        )}
      </div>
      {/* While availability loads, its line is held in the shape it most often takes — the reason (two lines on a
          phone), then "Where to watch" — so the hero doesn't grow when it arrives. */}
      {plan.primary?.kind === "loading" && !plan.summary && (
        <div aria-hidden className="mt-4 flex max-w-160 flex-wrap items-center gap-x-3 gap-y-1">
          <div className="flex flex-col max-sm:w-full">
            <Skeleton shape="xs" className="my-px h-4 w-72 max-w-full" />
            <Skeleton shape="xs" className="my-px h-4 w-44 sm:hidden" />
          </div>
          <div className="flex min-h-8 items-center max-sm:min-h-11">
            <Skeleton shape="xs" className="h-4 w-28" />
          </div>
        </div>
      )}
      {plan.summary?.kind === "upcoming" && d.upcoming ? (
        <UpcomingLine title={d} upcoming={d.upcoming} today={today} />
      ) : (
        plan.summary &&
        plan.summary.kind !== "upcoming" && (
          <AvailabilityLine summary={plan.summary} offerRows={offerRows} kids={kids} onRetry={() => void avail.refetch()} retrying={avail.isFetching} onSignIn={() => actions.requireAuth("watch")} />
        )
      )}
      {/* A series on air: its next season or episode, under where it plays from. */}
      {(d.upcoming?.kind === "season" || d.upcoming?.kind === "episode") && <UpcomingLine title={d} upcoming={d.upcoming} today={today} className={plan.summary ? "mt-2" : undefined} />}
      {probing && auto && <TorrentProbe title={d} source={auto} onChange={onProbe} />}
      {copies?.servers.some((s) => s.kind === "torrserver") && avail.state.kind === "playable" && (
        <CopyProbe copies={copies} all={avail.data?.servers ?? []} languages={languages} studios={studios} originalLanguage={d.originalLanguage} titleId={memoryId(d)} onChange={onCopyFace} />
      )}
      <GuestGate {...actions.gate} />
      {d.trailer && <TrailerDialog video={trailerOpen ? d.trailer : null} title={d.title} onClose={() => setTrailerOpen(false)} />}
    </div>
  );
}

/** How long a TorrServer search may run before the main button stops waiting for it and opens the sources screen. */
const SEARCH_HOLD_MS = 3000;

/** The main button: a link where it goes somewhere, a button where it acts. */
function PrimaryButton({ primary, href, busy, onTrailer, onRelease }: { primary: NonNullable<Primary>; href: string; busy: boolean; onTrailer: () => void; onRelease: () => void }) {
  const t = useTranslations("titlePage");
  const tt = useTranslations("title");
  const cls = buttonClass("primary", "lg", "w-full md:min-w-44");
  if (primary.kind === "loading")
    return (
      <span className={cn(cls, "pointer-events-none opacity-80")} role="status">
        <RefreshCw aria-hidden className="animate-spin" />
        {tt("checkingAvailability")}
      </span>
    );
  if (primary.kind === "resume" || primary.kind === "watch")
    return (
      <Link href={href} className={cls}>
        <Play aria-hidden className="fill-current" />
        {primary.kind === "resume" ? t("resume") : tt("play")}
      </Link>
    );
  if (primary.kind === "watchRelease")
    return (
      <Button size="lg" loading={busy} onClick={onRelease} className="w-full md:min-w-44">
        <Play aria-hidden className="fill-current" />
        {tt("play")}
      </Button>
    );
  if (primary.kind === "sources")
    return (
      <Link href={sourcesHref(href)} className={cls}>
        {primary.label === "watch" ? <Play aria-hidden className="fill-current" /> : <Search aria-hidden />}
        {primary.label === "watch" ? tt("play") : t("findSource")}
      </Link>
    );
  return (
    <Button size="lg" icon={Clapperboard} onClick={onTrailer} className="w-full md:min-w-44">
      {t("trailer")}
    </Button>
  );
}

/**
 * What is still to come, as a line under the actions: the date in white, how far off it is, and "Add to calendar" once
 * it is dated — in place of the availability line for a title not out yet, under it for a series' next season or
 * episode.
 */
function UpcomingLine({ title: d, upcoming, today, className }: { title: TitleCore; upcoming: NonNullable<TitleCore["upcoming"]>; today: string; className?: string }) {
  const { text, until } = useUpcomingCopy()(upcoming, today);
  return (
    <div className={cn("mt-4 flex max-w-160 flex-wrap items-center gap-x-3 gap-y-1 text-body-s text-text-2", className)}>
      <p className="flex items-start gap-2">
        <CalendarClock aria-hidden className="mt-0.5 size-4 shrink-0" />
        <span>
          <span className="font-semibold text-text-1">{text}</span>
          {until && ` · ${until}`}
        </span>
      </p>
      {upcoming.date && <AddToCalendar title={d} variant="tertiary" size="sm" />}
    </div>
  );
}

/**
 * One line of availability under the actions: a fact and the next step — most
 * often "Where to watch ⌄", which brings that section of this page up (a jump, not a step in the history).
 */
function AvailabilityLine({
  summary: s,
  offerRows,
  kids,
  onRetry,
  retrying,
  onSignIn,
}: {
  summary: Exclude<NonNullable<Summary>, { kind: "upcoming" }>;
  offerRows: ServiceOffer[];
  kids: boolean;
  onRetry: () => void;
  retrying: boolean;
  onSignIn: () => void;
}) {
  const t = useTranslations("titlePage");
  const tt = useTranslations("title");
  const tm = useTranslations("common");
  if (s.kind === "offers" && offerRows.length > 0) return <OffersPill rows={offerRows} />;
  const where = (
    // biome-ignore lint/a11y/useValidAnchor: a link to the section (opened in a new tab, it lands there); a press scrolls to it smoothly, without a step in the history
    <a
      href="#watch"
      className={linkClass("action")}
      onClick={(e) => {
        e.preventDefault();
        scrollToSection("watch");
      }}
    >
      {tt("availability")}
      <ChevronDown aria-hidden className="size-4 shrink-0" />
    </a>
  );
  let icon: ReactNode = <Info aria-hidden className="size-4 shrink-0" />;
  let text: ReactNode;
  let next: ReactNode = where;
  switch (s.kind) {
    case "copy": {
      icon = <Server aria-hidden className="size-4 shrink-0" />;
      // What "Watch" starts, in the card's words; the other copies are the card's "Copy" choice, not counted here.
      // A TorrServer copy: "Already on your TorrServer «torr» · [HD] Russian · LostFilm" — as a found release.
      if (s.torrServer) {
        text = (
          <>
            {t("onTorrServer", { server: s.server })}
            {(s.marks?.length || s.heard) && " · "}
            <QualityLine marks={s.marks ?? []} words={[s.heard]} />
          </>
        );
        break;
      }
      // "On «Home» [4K] [Dolby Vision]": the marks say the resolution, never the words too.
      text = s.marks?.length ? (
        <>
          {[t("onServer", { server: s.server }), resolutionBesideMarks(s.resolution)].filter(Boolean).join(" · ")}
          <QualityBadges className="ms-2" marks={s.marks} />
        </>
      ) : (
        [t("onServer", { server: s.server }), s.resolution].filter(Boolean).join(" · ")
      );
      break;
    }
    case "release":
      icon = <Magnet aria-hidden className="size-4 shrink-0" />;
      // "Through TorrServer «torr» · [4K] [Dolby Vision] Ukrainian · dub": the marks where the summary goes.
      text = s.marks?.length ? <Slotted text={t("viaRelease", { name: s.name, summary: SLOT })} node={<QualityLine marks={s.marks} words={[s.summary]} />} /> : t("viaRelease", { name: s.name, summary: s.summary });
      break;
    case "searching":
      icon = <Magnet aria-hidden className="size-4 shrink-0" />;
      text = t("searching", { name: s.name });
      break;
    case "manual":
      icon = <Magnet aria-hidden className="size-4 shrink-0" />;
      text = t("manualSearch", { name: s.name });
      break;
    case "nothingFound":
      text = s.offers.length ? `${t("nothingFound")} · ${t("offers", { services: s.offers.join(", ") })}` : t("nothingFound");
      if (s.offers.length) icon = <Tv aria-hidden className="size-4 shrink-0" />;
      break;
    case "searchFailed":
      icon = <CircleAlert aria-hidden className="size-4 shrink-0 text-warning" />;
      text = s.offers.length ? `${tt("tsFailed", { name: s.name })} ${t("offers", { services: s.offers.join(", ") })}` : tt("tsFailed", { name: s.name });
      break;
    case "offers":
      icon = <Tv aria-hidden className="size-4 shrink-0" />;
      text = t("offers", { services: s.offers.join(", ") });
      break;
    case "noServers":
      text = t("noServers");
      next = (
        <ActionLink variant="action" arrow href="/settings/connections">
          {tt("connectServer")}
        </ActionLink>
      );
      break;
    case "notOnServers":
      text = t("notOnServers");
      break;
    case "indexing":
      text = tt("statusIndexing", { names: s.names.join(", ") });
      break;
    case "unreachable":
      icon = <CircleAlert aria-hidden className="size-4 shrink-0 text-warning" />;
      text = tt("statusUnreachable", { names: s.names.join(", ") });
      next = kids ? null : (
        <ActionLink variant="action" arrow href="/settings/connections">
          {tt("checkConnection")}
        </ActionLink>
      );
      break;
    case "error":
      icon = <CircleAlert aria-hidden className="size-4 shrink-0 text-warning" />;
      text = tt("statusError");
      next = (
        <Button variant="tertiary" size="sm" icon={RefreshCw} loading={retrying} onClick={onRetry}>
          {tm("retry")}
        </Button>
      );
      break;
    case "guest":
      text = t("guest");
      next = (
        <Button variant="tertiary" size="sm" onClick={onSignIn}>
          {tt("signInToWatch")}
        </Button>
      );
      break;
  }
  return (
    <div className="mt-4 flex max-w-160 flex-wrap items-center gap-x-3 gap-y-1 text-body-s text-text-2" aria-live="polite">
      {/* A search in progress keeps the shape its answer most often takes on a phone — two lines, then "Where to watch"
          — so the line doesn't shrink and grow back when it ends. */}
      <p className={cn("flex items-start gap-2", s.kind === "searching" && "max-sm:min-h-9 max-sm:w-full")}>
        <span className="mt-0.5">{icon}</span>
        <span>{text}</span>
      </p>
      {next}
    </div>
  );
}

// How a service offers the title, as "Where to watch" groups it: in a subscription, free (with ads), for money.
const OFFER_KIND = { flatrate: "title.offerFlatrate", free: "title.offerFree", ads: "title.offerAds", rent: "title.offerRent", buy: "title.offerBuy" } as const;

/**
 * Where it streams and nothing else to say: a pill of glass under the actions — the services' logos overlapping, the
 * first one's name, how many more and how they offer it ("HBO Max and 2 more · Subscription"; the way is left out when
 * they differ), and a chevron: it brings "Where to watch" up on this page (a jump, not a step in the history).
 */
function OffersPill({ rows }: { rows: ServiceOffer[] }) {
  const t = useTranslations();
  const [first] = rows;
  const found = [...new Set(rows.flatMap((r) => r.kinds.map((k) => OFFER_KIND[k])))];
  // Rent and buy together are one way: "Rent or buy".
  const ways = found.length === 2 && found.includes("title.offerRent") && found.includes("title.offerBuy") ? (["title.offersPaid"] as const) : found;
  const way = ways.length === 1 && ways[0] ? t(ways[0]) : null;
  if (!first) return null;
  return (
    // biome-ignore lint/a11y/useValidAnchor: a link to the section (opened in a new tab, it lands there); a press scrolls to it smoothly, without a step in the history
    <a
      href="#watch"
      onClick={(e) => {
        e.preventDefault();
        scrollToSection("watch");
      }}
      className={cn(
        "mt-4 inline-flex h-12 max-w-full items-center gap-3 rounded-full bg-(--glass) ps-1.5 pe-3.5 text-body text-text-1 transition-colors duration-base ease-base hover:bg-(--glass-hover) active:bg-(--glass-press)",
        GLASS,
      )}
    >
      <span aria-hidden className="flex shrink-0">
        {rows.slice(0, 3).map(({ provider: p, name }, i) => (
          <span key={name} className={cn("grid size-9 place-items-center overflow-hidden rounded-sm bg-surface-2 text-text-2 ring-2 ring-bg", i > 0 && "-ms-2.5")}>
            {p.logoPath ? <img src={tmdbImage(p.logoPath, "w92") ?? undefined} alt="" className="size-full object-cover" /> : <Tv className="size-4" />}
          </span>
        ))}
      </span>
      {/* A long name gives way first; how many more and how they offer it stay whole (how — from `sm`: a phone keeps the name). */}
      <span className="flex min-w-0 items-center gap-1 whitespace-nowrap">
        <span className="truncate font-semibold">{first.name}</span>
        {rows.length > 1 && <span className="shrink-0">{t("personPage.seenMore", { count: rows.length - 1 })}</span>}
        {way && <span className="shrink-0 text-text-2 max-sm:hidden">{`· ${way}`}</span>}
        <span className="sr-only">{` · ${t("title.availability")}`}</span>
      </span>
      <ChevronDown aria-hidden className="size-4 shrink-0 text-text-2" />
    </a>
  );
}

