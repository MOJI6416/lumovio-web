/** A moment's day (YYYY-MM-DD) in a zone. */
export function dayIn(at: Date, zone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

/** A moment's time of day in a zone, in the language's own way ("05:00", "09:00 PM"), the zone named where asked. */
export function timeIn(at: Date, zone: string, locale: string, named = false): string {
  return new Intl.DateTimeFormat(locale, { timeZone: zone, hour: "2-digit", minute: "2-digit", ...(named ? { timeZoneName: "shortGeneric" } : {}) }).format(at);
}
