"use client";

import { useEffect, useRef } from "react";

/**
 * The screen locked against touches: every press on the player is caught before anything of the player sees it — the
 * controls, its gestures, the buttons — save those inside `[data-lock-ui]` (the lock itself); a press let go there
 * calls `onBlocked` (the lock shows).
 */
export function useTouchLock(container: HTMLElement | null, locked: boolean, onBlocked: () => void) {
  const latest = useRef(onBlocked);
  latest.current = onBlocked;
  useEffect(() => {
    if (!container || !locked) return;
    const block = (e: Event) => {
      if (e.target instanceof Element && e.target.closest("[data-lock-ui]")) return;
      e.stopPropagation();
      if (e.cancelable && e.type !== "pointerdown") e.preventDefault();
      if (e.type === "pointerup") latest.current();
    };
    const types = ["pointerdown", "pointermove", "pointerup", "pointercancel", "click", "dblclick", "contextmenu", "touchstart", "touchend"];
    for (const t of types) container.addEventListener(t, block, true);
    return () => {
      for (const t of types) container.removeEventListener(t, block, true);
    };
  }, [container, locked]);
}

/** A viewing's lock goes on to the one opened right after it for the same title (the next episode, a source reopened). */
let lockCarried: { title: string | null; at: number } | null = null;
export function carryLock(title: string | null) {
  lockCarried = { title, at: Date.now() };
}
export function takeLock(title: string | null) {
  const c = lockCarried;
  lockCarried = null;
  return Boolean(c && c.title === title && Date.now() - c.at < 120_000);
}

/**
 * Two fingers on the picture spreading apart — `onPinch(true)` (fill the screen) — or closing in — `onPinch(false)`
 * (the whole frame), once a gesture. The browser's own zoom doesn't take it (the video is `touch-action: none`), and its
 * fingers' release is no tap of the player's.
 */
export function usePinch(container: HTMLElement | null, enabled: boolean, onPinch: (out: boolean) => void) {
  const latest = useRef(onPinch);
  latest.current = onPinch;
  useEffect(() => {
    const video = container?.querySelector("video");
    if (!video || !enabled) return;
    const fingers = new Map<number, { x: number; y: number }>();
    let from = 0;
    let done = false;
    let used = new Set<number>();
    const spread = () => {
      const [a, b] = [...fingers.values()];
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    };
    const down = (e: PointerEvent) => {
      if (e.pointerType !== "touch" || e.target !== video) return;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.size === 2) {
        from = spread();
        done = false;
      }
    };
    const move = (e: PointerEvent) => {
      if (!fingers.has(e.pointerId)) return;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.size !== 2 || done || from < 1) return;
      const ratio = spread() / from;
      if (ratio > 1.25 || ratio < 0.8) {
        done = true;
        used = new Set(fingers.keys());
        latest.current(ratio > 1);
      }
    };
    const up = (e: PointerEvent) => {
      fingers.delete(e.pointerId);
      if (fingers.size < 2) from = 0;
      // The pinch's fingers let go: not a tap of the player's.
      if (used.delete(e.pointerId)) e.stopPropagation();
    };
    video.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
    return () => {
      video.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
    };
  }, [container, enabled]);
}

/** How long a press on the picture is held before it counts, and how far the finger may move meanwhile. */
const HOLD_MS = 500;
const HOLD_SLOP = 12;

/**
 * A press held on the picture — a finger for half a second, hardly moving, or the mouse's left button: `onHold(true)`,
 * and `onHold(false)` when it is let go. The press that held is no tap: neither its release nor its click reaches the
 * player's own gestures (the controls shown or hidden, pause, a double tap's ±10), and a phone shows no menu of its own
 * for the long press. A second finger is a pinch, not a hold.
 */
export function useHold(container: HTMLElement | null, enabled: boolean, onHold: (held: boolean) => void) {
  const latest = useRef(onHold);
  latest.current = onHold;
  useEffect(() => {
    const video = container?.querySelector("video");
    if (!video || !enabled) return;
    let timer: number | undefined;
    let press: { id: number; x: number; y: number } | null = null;
    let held = false;
    let swallowClick = false;
    const wait = () => {
      window.clearTimeout(timer);
      press = null;
    };
    const down = (e: PointerEvent) => {
      if (!e.isPrimary || e.button !== 0 || e.target !== video) return wait();
      press = { id: e.pointerId, x: e.clientX, y: e.clientY };
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        held = true;
        latest.current(true);
      }, HOLD_MS);
    };
    const move = (e: PointerEvent) => {
      if (!press || held || e.pointerId !== press.id) return;
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > HOLD_SLOP) wait();
    };
    const up = (e: PointerEvent) => {
      if (!press || e.pointerId !== press.id) return;
      wait();
      if (!held) return;
      held = false;
      latest.current(false);
      // Not a tap of the player's: caught before it reaches them.
      e.stopPropagation();
      swallowClick = e.type === "pointerup";
    };
    const click = (e: MouseEvent) => {
      if (!swallowClick) return;
      swallowClick = false;
      e.stopPropagation();
      e.preventDefault();
    };
    const menu = (e: Event) => {
      if (press || held) e.preventDefault();
    };
    // A second finger anywhere starts a pinch: the hold waiting for the first one is off.
    const second = (e: PointerEvent) => {
      if (!e.isPrimary && !held) wait();
    };
    video.addEventListener("pointerdown", down);
    window.addEventListener("pointerdown", second, true);
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
    window.addEventListener("click", click, true);
    video.addEventListener("contextmenu", menu);
    return () => {
      window.clearTimeout(timer);
      video.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerdown", second, true);
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
      window.removeEventListener("click", click, true);
      video.removeEventListener("contextmenu", menu);
      // Stopped while held (paused, a menu opened): back to the speed it had.
      if (held) latest.current(false);
    };
  }, [container, enabled]);
}
