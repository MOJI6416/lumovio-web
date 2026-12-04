import type { ReactNode } from "react";
import { ClientMessages } from "@/i18n/ClientMessages";

export default function CompanyLayout({ children }: { children: ReactNode }) {
  return <ClientMessages scope="company">{children}</ClientMessages>;
}
