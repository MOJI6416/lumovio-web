"use client";

import { useState } from "react";

/** A player setting of this device (the ambient light, filling the screen), remembered in its storage. */
export function useDeviceFlag(key: string, initial: boolean) {
  const [on, setOn] = useState(() => {
    try {
      const saved = localStorage.getItem(key);
      return saved === null ? initial : saved === "1";
    } catch {
      return initial;
    }
  });
  const set = (next: boolean) => {
    setOn(next);
    try {
      localStorage.setItem(key, next ? "1" : "0");
    } catch {
      /* storage unavailable: for this viewing only */
    }
  };
  return [on, set] as const;
}
