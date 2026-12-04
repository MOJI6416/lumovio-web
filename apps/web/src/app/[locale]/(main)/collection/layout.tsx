import type { ReactNode } from "react";
import { ClientMessages } from "@/i18n/ClientMessages";

export default function CollectionLayout({ children }: { children: ReactNode }) {
  return <ClientMessages scope="collection">{children}</ClientMessages>;
}
