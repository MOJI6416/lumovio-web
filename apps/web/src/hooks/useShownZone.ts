"use client";

import { shownZone } from "@lumovio/contracts/zones";
import { useMemo, useSyncExternalStore } from "react";

const never = () => () => {};
const deviceZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || null;

/**
 * The zone episode times are shown in for a profile of this country (null: the profile names none). The server and
 * the first render go by the country alone, as the page is drawn there; the device's own zone joins after: kept when
 * the device is in that country, else the country's zone, named beside the time. A guest's times wait for the device.
 */
export function useShownZone(country: string | null | undefined): { zone: string; named: boolean } | null {
  const device = useSyncExternalStore(never, deviceZone, () => null);
  return useMemo(() => shownZone(country, device), [country, device]);
}

