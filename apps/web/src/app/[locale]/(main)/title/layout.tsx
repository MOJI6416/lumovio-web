import type { ReactNode } from "react";
import { ClientMessages } from "@/i18n/ClientMessages";

export default function TitleLayout({ children }: { children: ReactNode }) {
  return <ClientMessages scope="title">{children}</ClientMessages>;
}
