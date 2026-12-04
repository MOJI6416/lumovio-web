import type { ReactNode } from "react";
import { TvApp } from "@/components/tvui/shell/TvApp";
import { ClientMessages } from "@/i18n/ClientMessages";

/** The TV shell: every address of a device in TV mode is answered here (proxy.ts). */
export default function TvLayout({ children }: { children: ReactNode }) {
  return (
    <ClientMessages scope="tv">
      <TvApp>{children}</TvApp>
    </ClientMessages>
  );
}
