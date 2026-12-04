import type { ReactNode } from "react";
import { ClientMessages } from "@/i18n/ClientMessages";

export default function CalendarLayout({ children }: { children: ReactNode }) {
  return <ClientMessages scope="calendar">{children}</ClientMessages>;
}
