import type { ReactNode } from "react";
import { BrandLoader } from "@/components/ui/BrandMotion";
import { cn } from "@/components/ui/cn";

/**
 * The loader in the middle of a TV's screen: the launch's scene (tvui/sources/TvLaunch) and the player waiting for its
 * picture or data (TvChrome) draw the same one in the same place, so the launch going on into the player only changes
 * its words. `veil`: over a picture, a dark box under the words; `late`: shown after --loader-delay (a launch faster
 * than that stays one dark frame).
 */
export function TvLoader({ status, detail, veil = false, late = false }: { status: string; detail?: ReactNode; veil?: boolean; late?: boolean }) {
  return (
    <div className="pointer-events-none absolute inset-0 grid place-items-center" role="status" aria-live="polite">
      <div className={cn("flex max-w-240 flex-col items-center gap-4 rounded-md px-8 py-6 text-center", veil && "bg-stage/50", late && "loader-appear")}>
        <BrandLoader size="lg" />
        <p className="text-body-l font-semibold text-text-1">{status}</p>
        {detail && <p className="break-words text-body text-text-2 tabular-nums">{detail}</p>}
      </div>
    </div>
  );
}
