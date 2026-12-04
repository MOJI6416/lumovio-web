import type { ReactNode } from "react";
import { ClientMessages } from "@/i18n/ClientMessages";

export default function BrowseLayout({ children }: { children: ReactNode }) {
  return <ClientMessages scope="browse">{children}</ClientMessages>;
}
