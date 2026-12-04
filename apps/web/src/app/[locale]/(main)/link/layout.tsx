import type { ReactNode } from "react";
import { ClientMessages } from "@/i18n/ClientMessages";

export default function LinkLayout({ children }: { children: ReactNode }) {
  return <ClientMessages scope="link">{children}</ClientMessages>;
}
