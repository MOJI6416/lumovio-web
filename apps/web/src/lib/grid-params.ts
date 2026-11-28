// Apart from ./discover: the header reads it on every page, and the grid's state (genre keys, filters) stays out of
// every page's first load.

/** A section page shows its landing unless the URL asks for the grid (filters, sort or "view all"). */
export function wantsGrid(get: (k: string) => string | null | undefined): boolean {
  return ["genres", "sort", "yearFrom", "yearTo", "ratingMin", "language", "country", "tags", "view", "kind", "without", "runtimeMax", "type", "status", "votesMin", "votesMax", "nospecials", "episodesMax", "imdbVotesMax", "opinions", "mood"].some((k) =>
    Boolean(get(k)),
  );
}
