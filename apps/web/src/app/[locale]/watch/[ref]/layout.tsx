import type { ReactNode } from "react";
import { BootBoundary } from "@/components/shell/BootBoundary";
import { ClientMessages } from "@/i18n/ClientMessages";

/** Opened by its address, the player's page shows the intro on the stage while its title loads. */
export default function WatchLayout({ children }: { children: ReactNode }) {
  return (
    <ClientMessages scope="watch">
      <BootBoundary stage>{children}</BootBoundary>
    </ClientMessages>
  );
}
