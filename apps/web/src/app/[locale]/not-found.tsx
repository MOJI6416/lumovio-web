import { Search } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Shell } from "@/components/shell/Shell";
import { buttonClass } from "@/components/ui/Button";
import { cn } from "@/components/ui/cn";
import { EmptyState } from "@/components/ui/EmptyState";
import { inputClass } from "@/components/ui/styles";
import { getPathname, Link } from "@/i18n/navigation";
import { LOGO_HEIGHT, MARK_PATHS } from "@/lib/brand";

/**
 * The branded 404 for any unknown address, in the visitor's language, inside the shell: the
 * header and footer stay, the page state — Lumovio's mark in a circle, "Page not found", a search field (a plain form
 * to the search page, so it works before any script) and "Home".
 */
export default async function NotFound() {
  const t = await getTranslations();
  const locale = await getLocale();
  return (
    <Shell>
      {/* A nested not-found takes no metadata: the tab is named here; Next adds noindex to a 404 itself. */}
      <title>{`${t("errors.notFoundTitle")} · ${t("common.appName")}`}</title>
      <EmptyState
        variant="page"
        art={
          <span className="flex size-30 items-center justify-center rounded-full bg-text-1/6">
            <svg aria-hidden viewBox={`0 0 110 ${LOGO_HEIGHT}`} className="h-12 w-auto">
              <g transform="scale(.875)" fill="var(--brand-mark)">
                {MARK_PATHS.map((d) => (
                  <path key={d} d={d} />
                ))}
              </g>
            </svg>
          </span>
        }
        title={t("errors.notFoundTitle")}
        about={t("errors.notFoundText")}
        action={
          <div className="flex w-96 max-w-[calc(100vw-2*var(--gutter))] flex-col items-center gap-4">
            <search className="w-full">
              <form action={getPathname({ href: "/search", locale })} className="relative">
                <Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2 text-text-3" />
                <input type="search" name="q" aria-label={t("search.label")} placeholder={t("search.placeholder")} className={cn(inputClass, "h-12 ps-10")} />
              </form>
            </search>
            <Link href="/" className={buttonClass("tertiary", "lg")}>
              {t("shell.toHome")}
            </Link>
          </div>
        }
      />
    </Shell>
  );
}
