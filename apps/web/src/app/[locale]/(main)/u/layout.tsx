import type { ReactNode } from "react";
import { ClientMessages } from "@/i18n/ClientMessages";

export default function ULayout({ children }: { children: ReactNode }) {
  return <ClientMessages scope="u">{children}</ClientMessages>;
}
