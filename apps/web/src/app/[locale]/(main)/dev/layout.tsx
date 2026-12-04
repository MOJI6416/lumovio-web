import type { ReactNode } from "react";
import { ClientMessages } from "@/i18n/ClientMessages";

export default function DevLayout({ children }: { children: ReactNode }) {
  return <ClientMessages scope="dev">{children}</ClientMessages>;
}
