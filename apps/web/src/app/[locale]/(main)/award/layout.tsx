import type { ReactNode } from "react";
import { ClientMessages } from "@/i18n/ClientMessages";

export default function AwardLayout({ children }: { children: ReactNode }) {
  return <ClientMessages scope="award">{children}</ClientMessages>;
}
