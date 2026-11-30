import { getLocale, getTranslations } from "next-intl/server";
import { KidsRestricted } from "@/components/profiles/KidsRestricted";
import { ServiceUnavailable } from "@/components/shell/ServiceUnavailable";
import { RemoteControl } from "@/components/tv/RemoteControl";
import { PageHeader } from "@/components/ui/PageHeader";
import { redirect } from "@/i18n/navigation";
import { getMeState } from "@/lib/server-api";

export async function generateMetadata() {
  const t = await getTranslations("remote");
  return { title: t("title"), robots: { index: false } };
}

/**
 * The phone remote of the account's TVs: an adult profile on a phone or a computer. Reached from the header while a TV
 * is open (RemoteEntry), from "Watch on TV" and from Settings → Devices. The remote is a screen of its own, without
 * the site's header, tab bar and footer (RemoteControl); a kids profile and an API that doesn't answer get the
 * ordinary page that says so.
 */
export default async function RemotePage() {
  const me = await getMeState();
  if (!me) redirect({ href: `/auth/sign-in?next=${encodeURIComponent("/remote")}`, locale: await getLocale() });
  const t = await getTranslations("remote");
  if (me === "unavailable" || me?.activeProfile?.isKids)
    return (
      <div className="page-x">
        <div className="mx-auto max-w-sm">
          <PageHeader title={t("title")} />
          {me === "unavailable" ? <ServiceUnavailable /> : <KidsRestricted from="/remote" />}
        </div>
      </div>
    );
  return (
    <div className="page-x">
      <RemoteControl />
    </div>
  );
}
