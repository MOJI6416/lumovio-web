/*
 * The time zone of a profile's country, for episode times (the site) and the time of day a digest goes out (the
 * server). A country spread over several zones names its main one and the westernmost and easternmost: a device
 * whose clock is within them is taken to be in the country and keeps its own zone.
 */

/** The main zone of each country a profile can choose, and its westernmost and easternmost where it has several. */
const ZONES: Record<string, string | readonly [main: string, west: string, east: string]> = {
  AE: "Asia/Dubai",
  AR: "America/Argentina/Buenos_Aires",
  AU: ["Australia/Sydney", "Australia/Perth", "Australia/Sydney"],
  BR: ["America/Sao_Paulo", "America/Rio_Branco", "America/Noronha"],
  CA: ["America/Toronto", "America/Vancouver", "America/St_Johns"],
  CN: "Asia/Shanghai",
  DE: "Europe/Berlin",
  ES: ["Europe/Madrid", "Atlantic/Canary", "Europe/Madrid"],
  FR: "Europe/Paris",
  GB: "Europe/London",
  ID: ["Asia/Jakarta", "Asia/Jakarta", "Asia/Jayapura"],
  IN: "Asia/Kolkata",
  IT: "Europe/Rome",
  JP: "Asia/Tokyo",
  KR: "Asia/Seoul",
  KZ: ["Asia/Almaty", "Asia/Aqtobe", "Asia/Almaty"],
  MX: ["America/Mexico_City", "America/Tijuana", "America/Cancun"],
  NL: "Europe/Amsterdam",
  PL: "Europe/Warsaw",
  PT: ["Europe/Lisbon", "Atlantic/Azores", "Europe/Lisbon"],
  RU: ["Europe/Moscow", "Europe/Kaliningrad", "Asia/Kamchatka"],
  SA: "Asia/Riyadh",
  SE: "Europe/Stockholm",
  TR: "Europe/Istanbul",
  UA: "Europe/Kyiv",
  US: ["America/New_York", "Pacific/Honolulu", "America/New_York"],
};

/** The zone's offset from UTC at a moment, in minutes (+180 for Moscow). */
export function zoneOffset(zone: string, at: Date): number {
  const name = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "longOffset" }).formatToParts(at).find((p) => p.type === "timeZoneName")?.value ?? "GMT";
  const m = /GMT([+-])(\d{1,2})(?::(\d{2}))?/.exec(name);
  return m ? (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] ?? 0)) : 0;
}

/** The main zone of a country (two letters), or null when Lumovio doesn't know it. */
export function countryZone(country: string | null | undefined): string | null {
  const z = country ? ZONES[country] : undefined;
  return z === undefined ? null : typeof z === "string" ? z : z[0];
}

/**
 * The zone a profile's episode times are shown in: the device's own where the device is in the profile's country (its
 * clock within the country's zones) or the profile names no country Lumovio knows; else the country's main zone,
 * which the time then names (`named`). Without a device (the server), the country's zone; null when neither is known.
 */
export function shownZone(country: string | null | undefined, device: string | null, at = new Date()): { zone: string; named: boolean } | null {
  const z = country ? ZONES[country] : undefined;
  if (z === undefined) return device ? { zone: device, named: false } : null;
  const [main, west, east] = typeof z === "string" ? [z, z, z] : z;
  if (!device) return { zone: main, named: false };
  const own = zoneOffset(device, at);
  return own >= zoneOffset(west, at) && own <= zoneOffset(east, at) ? { zone: device, named: false } : { zone: main, named: true };
}
