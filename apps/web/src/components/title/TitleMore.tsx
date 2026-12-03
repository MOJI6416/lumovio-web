"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CircleCheck, Ellipsis, EyeOff, Flag, Heart, ImageIcon, ListPlus, Share2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { CreateListDialog } from "@/components/library/CreateListDialog";
import { ListPicker } from "@/components/media/ListPicker";
import { NotInterestedDialog } from "@/components/media/NotInterestedDialog";
import { usePersonalActions } from "@/components/media/usePersonalActions";
import { useSession } from "@/components/providers/Providers";
import { GuestGate } from "@/components/shell/GuestGate";
import { IconButton } from "@/components/ui/IconButton";
import { Menu, MenuCheckboxItem, MenuItem } from "@/components/ui/Menu";
import { useSetLibraryState } from "@/hooks/useLibraryState";
import { api } from "@/lib/api";
import { useAction } from "@/lib/use-action";
import { randomId } from "@/lib/random-id";
import type { TitleLibraryState } from "@lumovio/contracts";
import { isOngoing, showWatched, type TitleCore } from "./core";
import { titleKey } from "@/lib/slug";

// The picture chooser and the report dialog load when they are opened, not with the title page (bundle budget).
const ArtChooser = lazy(() => import("./ArtChooser").then((m) => ({ default: m.ArtChooser })));
const ReportMistakeDialog = lazy(() => import("@/components/report/ReportMistakeDialog").then((m) => ({ default: m.ReportMistakeDialog })));

/**
 * The title hero's "More": Favourites, Watched (a series:
 * all of it, exactly undone), Not interested, Add to list… (the list picker with "New list"), new-episode alerts for a
 * series that still gets them (saying where they arrive), Share (the system sheet, else the link copied), Report a
 * mistake (not on a kids profile; a guest signs in first). The same
 * requests, toasts and Undo as a card's "More" (media/usePersonalActions). Loaded by TitleActions when approached.
 */
export function TitleMore({
  title: d,
  initialOpen,
  focusTrigger,
  label,
}: {
  title: TitleCore;
  initialOpen: boolean;
  focusTrigger: boolean;
  label: string;
}) {
  const t = useTranslations("titlePage");
  const tc = useTranslations("card");
  const a = usePersonalActions(d);
  const qc = useQueryClient();
  const setState = useSetLibraryState();
  const [open, setOpen] = useState(initialOpen);
  const [listsOpen, setListsOpen] = useState(false);
  const [newList, setNewList] = useState(false);
  const [hiding, setHiding] = useState(false);
  const [art, setArt] = useState(false);
  const [report, setReport] = useState(false);
  const ta = useTranslations("art");
  const tr = useTranslations("report");
  const kids = Boolean(useSession().me?.activeProfile?.isKids);
  const trigger = useRef<HTMLButtonElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when it takes the light button's place
  useEffect(() => {
    if (focusTrigger) trigger.current?.focus();
  }, []);

  const ongoing = isOngoing(d);
  const follow = useQuery({
    queryKey: ["follow", d.id],
    queryFn: () => api<{ following: boolean }>(`/api/follow/${d.id}`),
    enabled: a.signedIn && ongoing,
  });
  const followRequest = (on: boolean) => api("/api/follow", { method: "POST", json: { titleId: d.id, on } });
  const setFollow = useAction({
    run: (on: boolean) => followRequest(on),
    optimistic: (on) => {
      qc.setQueryData(["follow", d.id], { following: on });
      return () => qc.setQueryData(["follow", d.id], { following: !on });
    },
    // Where the alerts arrive is said when they are switched on; off needs no toast.
    success: (_r, on) => (on ? t("followOn", { title: d.title }) : null),
    undo: () => followRequest(false),
  });

  // A whole series at once, taken back exactly: only what this mark added goes again (or what this unmark removed comes
  // back). Once every aired episode is watched, the same item takes the mark off, as a season's does.
  const markShow = useAction({
    run: async (watched: boolean, undoKey: string) => {
      const s = await api<TitleLibraryState>("/api/history/mark", { method: "POST", json: { titleId: d.id, scope: "show", watched, undoKey } });
      setState(s);
      return s;
    },
    success: (_s, watched) => t(watched ? "showMarked" : "showUnmarked"),
    undo: async (_s, _watched, undoKey) => setState(await api<TitleLibraryState>("/api/history/mark/undo", { method: "POST", json: { undoKey } })),
  });

  const movie = d.kind === "movie";
  const allWatched = !movie && showWatched(d, a.state?.watchedEpisodes ?? []);
  // A circle on every width, beside "Watch" and "Watchlist".
  const triggerEl = <IconButton ref={trigger} icon={Ellipsis} variant="secondary" size="lg" label={label} />;

  return (
    <>
      <Menu open={open} onOpenChange={setOpen} label={label} title={d.title} align="start" trigger={triggerEl}>
        <MenuCheckboxItem icon={Heart} checked={a.isFavorite} onCheckedChange={(on) => void a.setFavorite(on)}>
          {tc("favorite")}
        </MenuCheckboxItem>
        {movie ? (
          <MenuCheckboxItem icon={CircleCheck} checked={a.watched} onCheckedChange={(on) => void a.setWatched(on)}>
            {tc("watched")}
          </MenuCheckboxItem>
        ) : (
          <MenuItem icon={CircleCheck} disabled={markShow.pending} onSelect={() => (a.signedIn ? void markShow.run(!allWatched, randomId()) : a.requireAuth("watched"))}>
            {allWatched ? t("unmarkShow") : t("markShow")}
          </MenuItem>
        )}
        {/* Guests have no recommendations to keep a title out of. Marking asks why (optional), as on a card; taking it back doesn't. */}
        {a.signedIn && (
          <MenuCheckboxItem icon={EyeOff} checked={a.hidden} onCheckedChange={(on) => (on ? setHiding(true) : void a.setHidden(false))}>
            {tc("notInterested")}
          </MenuCheckboxItem>
        )}
        <MenuItem icon={ListPlus} onSelect={() => (a.signedIn ? setListsOpen(true) : a.requireAuth("list"))}>
          {tc("addToList")}
        </MenuItem>
        {ongoing &&
          (a.signedIn ? (
            <MenuCheckboxItem icon={Bell} checked={Boolean(follow.data?.following)} disabled={setFollow.pending || follow.isPending} onCheckedChange={(on) => void setFollow.run(on)}>
              <span className="block">{t("follow")}</span>
              <span className="block text-body-s text-text-2">{t("followWhere")}</span>
            </MenuCheckboxItem>
          ) : (
            <MenuItem icon={Bell} onSelect={() => a.requireAuth("follow", "follow")}>
              {t("follow")}
            </MenuItem>
          ))}
        <MenuItem icon={Share2} onSelect={() => void a.share()}>
          {tc("share")}
        </MenuItem>
        {/* The profile's own background and logo for this page. */}
        {a.signedIn && (
          <MenuItem icon={ImageIcon} onSelect={() => setArt(true)}>
            {ta("menu")}
          </MenuItem>
        )}
        {!kids && d.code && (
          <MenuItem icon={Flag} onSelect={() => (a.signedIn ? setReport(true) : a.requireAuth("report"))}>
            {tr("action")}
          </MenuItem>
        )}
      </Menu>
      <GuestGate {...a.gate} />
      {a.signedIn && (
        <ListPicker
          open={listsOpen}
          onOpenChange={setListsOpen}
          title={d.title}
          actions={a}
          onNew={() => {
            setListsOpen(false);
            setNewList(true);
          }}
        />
      )}
      {a.signedIn && <CreateListDialog open={newList} onOpenChange={setNewList} onCreated={a.addToNewList} />}
      {a.signedIn && art && (
        <Suspense fallback={null}>
          <ArtChooser kind={d.kind} tmdbId={titleKey(d)} title={d.title} open onOpenChange={setArt} />
        </Suspense>
      )}
      {a.signedIn && report && d.code && (
        <Suspense fallback={null}>
          <ReportMistakeDialog open onOpenChange={setReport} kind="title" code={d.code} name={d.title} series={d.kind === "tv"} />
        </Suspense>
      )}
      {a.signedIn && (
        <NotInterestedDialog open={hiding} onOpenChange={setHiding} title={d.title} genreIds={d.genreIds} onConfirm={(reason) => void a.setHidden(true, undefined, reason)} />
      )}
    </>
  );
}
