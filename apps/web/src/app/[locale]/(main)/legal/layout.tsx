import type { ReactNode } from "react";
import { ClientMessages } from "@/i18n/ClientMessages";

export default function LegalLayout({ children }: { children: ReactNode }) {
  return <ClientMessages scope="legal">{children}</ClientMessages>;
}
