"use client";

import type { MediaKind } from "@lumovio/contracts";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { lazyControl } from "@/components/ui/lazy-swap";
import { Link } from "@/i18n/navigation";

const full = lazyControl(() => import("./CompanyPeekCard"));
type Full = Awaited<ReturnType<typeof full.load>>;

// A mouse resting this long on the link opens the window; leaving the link and the window for this long closes it —
// the time to cross the gap between them.
const OPEN_AFTER = 300;
const CLOSE_AFTER = 150;

/**
 * A studio's or a network's link in a title's details that, under a mouse, opens a window with the company's
 * best-known titles of the title's kind (./CompanyPeekCard, loaded at the first hover). A touch, a press and the
 * keyboard follow the link as before: the window previews the page the link leads to and nothing else.
 */
export function CompanyPeek({ href, code, kind, className, children }: { href: string; code: string; kind: MediaKind; className?: string; children: ReactNode }) {
  const anchor = useRef<HTMLAnchorElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [card, setCard] = useState<Full | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => () => clearTimeout(timer.current), []);
  const after = (ms: number, then: () => void) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(then, ms);
  };
  const stay = () => clearTimeout(timer.current);
  const leave = () => after(CLOSE_AFTER, () => setOpen(false));
  const close = () => {
    stay();
    setOpen(false);
  };
  return (
    <>
      <Link
        ref={anchor}
        href={href}
        className={className}
        onPointerEnter={(e) => {
          if (e.pointerType !== "mouse") return;
          void full.load().then((m) => setCard(() => m));
          if (open) stay();
          else after(OPEN_AFTER, () => setOpen(true));
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") leave();
        }}
        onPointerDown={close}
      >
        {children}
      </Link>
      {open && card && <card.CompanyPeekCard anchor={anchor} code={code} kind={kind} href={href} onEnter={stay} onLeave={leave} onClose={close} />}
    </>
  );
}
