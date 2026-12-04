import type { ReactNode } from "react";
import { ClientMessages } from "@/i18n/ClientMessages";

export default function ImportLayout({ children }: { children: ReactNode }) {
  return <ClientMessages scope="import">{children}</ClientMessages>;
}
