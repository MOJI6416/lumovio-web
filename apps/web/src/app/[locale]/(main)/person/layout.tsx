import type { ReactNode } from "react";
import { ClientMessages } from "@/i18n/ClientMessages";

export default function PersonLayout({ children }: { children: ReactNode }) {
  return <ClientMessages scope="person">{children}</ClientMessages>;
}
