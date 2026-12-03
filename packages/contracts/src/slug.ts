/** URL-friendly slug that keeps non-Latin scripts readable (Cyrillic, CJK…). */
export function slugify(input: string): string {
  return input
    .normalize("NFKD")
    // Strip accents from Latin letters only (é → e); Cyrillic й/ё keep their marks.
    .replace(/([a-zA-Z])[\u0300-\u036f]+/g, "$1")
    .normalize("NFC")
    .toLowerCase()
    .replace(/['’"]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}
