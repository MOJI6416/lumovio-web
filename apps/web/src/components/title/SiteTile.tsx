import { ExternalLink, Globe } from "lucide-react";
import { BRAND_NAMES, type Brand, BrandMark, isWordmark } from "@/components/media/BrandMark";

/**
 * A tile of "Elsewhere": the site's logo on its own card (a wordmark alone, an icon with the site's name, a site without
 * a logo by its address), ↗ in the corner — it leaves Lumovio, in a new tab. The logos are sized by the tile's text
 * (they are em-based): 20 px tall on a phone, 24 from `md`. On a phone the tiles are a row that scrolls sideways.
 */
export function SiteTile({ href, brand, label }: { href: string; brand?: Brand; label?: string }) {
  const name = label ?? (brand ? BRAND_NAMES[brand] : href);
  const logo = brand ? <BrandMark brand={brand} className="max-w-full" /> : null;
  return (
    <li className="max-sm:min-w-30 max-sm:shrink-0 max-sm:snap-start">
      <a
        href={href}
        target="_blank"
        rel="noreferrer noopener"
        aria-label={name}
        className="relative flex h-18 items-center justify-center gap-2 overflow-hidden rounded-lg bg-surface-1 px-4 text-h2 md:px-5 transition-colors duration-base ease-base hover:bg-surface-2"
      >
        {logo ?? <Globe aria-hidden className="size-5 shrink-0 text-text-2" />}
        {!(brand && isWordmark(brand)) && <span className="truncate text-body font-semibold text-text-1">{name}</span>}
        <ExternalLink aria-hidden className="absolute end-2.5 top-2.5 size-3.5 text-text-3" />
      </a>
    </li>
  );
}
