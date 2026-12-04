import type { ReactNode } from "react";
import { ClientMessages } from "@/i18n/ClientMessages";

export default function ListsLayout({ children }: { children: ReactNode }) {
  return <ClientMessages scope="lists">{children}</ClientMessages>;
}
