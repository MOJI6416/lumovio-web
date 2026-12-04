import type { ReactNode } from "react";
import { ClientMessages } from "@/i18n/ClientMessages";

export default function RemoteLayout({ children }: { children: ReactNode }) {
  return <ClientMessages scope="remote">{children}</ClientMessages>;
}
