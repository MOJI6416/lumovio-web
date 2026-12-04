import type { ReactNode } from "react";
import { ClientMessages } from "@/i18n/ClientMessages";

export default function SetupLayout({ children }: { children: ReactNode }) {
  return <ClientMessages scope="setup">{children}</ClientMessages>;
}
