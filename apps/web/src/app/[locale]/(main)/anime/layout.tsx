import type { ReactNode } from "react";
import { ClientMessages } from "@/i18n/ClientMessages";

export default function AnimeLayout({ children }: { children: ReactNode }) {
  return <ClientMessages scope="anime">{children}</ClientMessages>;
}
