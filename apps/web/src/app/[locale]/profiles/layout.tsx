import type { ReactNode } from "react";
import { ClientMessages } from "@/i18n/ClientMessages";

export default function ProfilesLayout({ children }: { children: ReactNode }) {
  return <ClientMessages scope="profiles">{children}</ClientMessages>;
}
