import type { ReactNode } from "react";
import { ClientMessages } from "@/i18n/ClientMessages";

export default function SearchLayout({ children }: { children: ReactNode }) {
  return <ClientMessages scope="search">{children}</ClientMessages>;
}
