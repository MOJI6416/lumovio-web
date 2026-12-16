"use client";

import { type RefObject, useEffect, useRef, useState } from "react";

export type Rotation = -90 | 0 | 90;

/** Project gravity onto the phone's horizontal axis. Gamma flips sign past the
 * vertical, where beta's cosine flips too. Ignore a phone lying on a table. */
export function landscapeAngle(beta: number | null, gamma: number | null): Rotation {
  if (beta === null || gamma === null) return 0;
  const side = Math.sin(gamma * Math.PI / 180) * Math.cos(beta * Math.PI / 180);
  return side > 0.75 ? -90 : side < -0.75 ? 90 : 0;
}

/** The time axis on screen runs downwards after a clockwise turn, upwards after the opposite turn. */
export function rotatedFraction(angle: Rotation, y: number, rect: Pick<DOMRect, "top" | "height">) {
  const f = Math.min(1, Math.max(0, (y - rect.top) / rect.height));
  return angle === 90 ? f : 1 - f;
}

const PORTRAIT = "(pointer: coarse) and (orientation: portrait)";

/** Turn the inline player only. The browser may require a gesture for sensor access,
 * or give no readings at all. Both directions remain available manually. */
export function usePlayerRotation(enabled: boolean, memory?: RefObject<Rotation>) {
  const [portrait, setPortrait] = useState(false);
  const [angle, setAngle] = useState<Rotation>(0);
  const [suggestion, setSuggestion] = useState<Rotation>(0);
  const direction = useRef<Rotation>(0);
  const requested = useRef(false);
  const [permission, setPermission] = useState(false);
  const waiting = useRef(0);

  useEffect(() => {
    if (!enabled) return;
    const mq = window.matchMedia(PORTRAIT);
    const update = () => {
      setPortrait(mq.matches);
      if (!mq.matches && memory) memory.current = 0;
      setAngle(mq.matches && memory ? memory.current : 0);
    };
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [enabled, memory]);

  useEffect(() => {
    if (memory && portrait) memory.current = angle;
  }, [angle, portrait, memory]);

  useEffect(() => {
    if (!enabled || !portrait || !window.DeviceOrientationEvent) return;
    let settle: number | undefined;
    let expire: number | undefined;
    const read = (event: DeviceOrientationEvent) => {
      const next = landscapeAngle(event.beta, event.gamma);
      // The first reading after a permission prompt belongs to the press that opened it.
      if (permission && waiting.current > Date.now() && next) {
        waiting.current = 0;
        setAngle(next);
      }
      if (direction.current === next) return;
      direction.current = next;
      window.clearTimeout(settle);
      window.clearTimeout(expire);
      setSuggestion(0);
      if (next) {
        settle = window.setTimeout(() => {
          setSuggestion(next);
          expire = window.setTimeout(() => setSuggestion(0), 6000);
        }, 400);
      }
    };
    window.addEventListener("deviceorientation", read);
    return () => {
      window.removeEventListener("deviceorientation", read);
      window.clearTimeout(settle);
      window.clearTimeout(expire);
      direction.current = 0;
      setSuggestion(0);
    };
  }, [enabled, portrait, permission]);

  const turn = async () => {
    const sensor = window.DeviceOrientationEvent as (typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> }) | undefined;
    if (!direction.current && !requested.current && sensor?.requestPermission) {
      requested.current = true;
      try {
        if (await sensor.requestPermission() === "granted") {
          waiting.current = Date.now() + 800;
          setPermission(true);
        }
      } catch {
        // A denied or unavailable sensor leaves the manual controls in place.
      }
    }
    if (window.matchMedia(PORTRAIT).matches) setAngle(direction.current || 90);
    setSuggestion(0);
  };
  const choose = (value: Rotation) => {
    waiting.current = 0;
    setSuggestion(0);
    setAngle(value);
  };
  return { portrait, angle: portrait ? angle : 0, suggestion, turn, flip: () => choose(angle === 90 ? -90 : 90), restore: () => choose(0) };
}
