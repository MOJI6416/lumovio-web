import type { ReactNode } from "react";
import { ClientMessages } from "@/i18n/ClientMessages";

export default function LibraryLayout({ children }: { children: ReactNode }) {
  return <ClientMessages scope="library">{children}</ClientMessages>;
}
