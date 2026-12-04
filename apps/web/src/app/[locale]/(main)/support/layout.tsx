import type { ReactNode } from "react";
import { ClientMessages } from "@/i18n/ClientMessages";

export default function SupportLayout({ children }: { children: ReactNode }) {
  return <ClientMessages scope="support">{children}</ClientMessages>;
}
