"use client";

import { Flag } from "lucide-react";
import { useTranslations } from "next-intl";
import { lazy, Suspense, useState } from "react";
import { useSession } from "@/components/providers/Providers";
import { GuestGate } from "@/components/shell/GuestGate";
import { Button } from "@/components/ui/Button";

// The dialog loads when it is opened, not with the page (bundle budget).
const ReportMistakeDialog = lazy(() => import("./ReportMistakeDialog").then((m) => ({ default: m.ReportMistakeDialog })));

/**
 * «Report a mistake» as a quiet button at the end of a page (a person's): the dialog for a signed-in adult profile, the
 * sign-in sheet for a guest; a kids profile doesn't report.
 */
export function ReportMistake({ kind, code, name }: { kind: "title" | "person"; code: string; name: string }) {
  const t = useTranslations("report");
  const { me } = useSession();
  const [open, setOpen] = useState(false);
  const [gate, setGate] = useState(false);
  if (me?.activeProfile?.isKids) return null;
  return (
    <>
      <Button variant="tertiary" size="sm" icon={Flag} className="-ms-3" onClick={() => (me ? setOpen(true) : setGate(true))}>
        {t("action")}
      </Button>
      {me && open && (
        <Suspense fallback={null}>
          <ReportMistakeDialog open onOpenChange={setOpen} kind={kind} code={code} name={name} />
        </Suspense>
      )}
      {!me && <GuestGate open={gate} onOpenChange={setGate} reason="report" />}
    </>
  );
}
