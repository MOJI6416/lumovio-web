import type { ReactNode } from "react";
import { ClientMessages } from "@/i18n/ClientMessages";

export default function StatsLayout({ children }: { children: ReactNode }) {
  return <ClientMessages scope="stats">{children}</ClientMessages>;
}
