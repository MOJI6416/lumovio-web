import type { AbstractIntlMessages } from "next-intl";
import { getMessages } from "next-intl/server";
import type { ReactNode } from "react";
import { CLIENT_MESSAGES, type ClientMessagesScope } from "./client-messages.gen";
import { pickMessages } from "./pick-messages";
import { ScopeMessages } from "./ScopeMessages";

/**
 * Gives the client components below it the messages of one part of the site, on top of those every page carries (the
 * root layout's). The lists come from scripts/client-messages.mjs, which finds a scope by this element in a route file.
 */
export async function ClientMessages({ scope, children }: { scope: ClientMessagesScope; children: ReactNode }) {
  const paths: readonly string[] = CLIENT_MESSAGES[scope];
  if (paths.length === 0) return children;
  return <ScopeMessages messages={pickMessages(await getMessages(), paths) as AbstractIntlMessages}>{children}</ScopeMessages>;
}
