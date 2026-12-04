"use client";

import { type AbstractIntlMessages, NextIntlClientProvider, useLocale, useMessages } from "next-intl";
import { type ReactNode, useEffect, useMemo, useSyncExternalStore } from "react";
import { mergeMessages } from "./pick-messages";

/** The messages above, with these laid over them; the time zone, formats and error handling stay the parent's. */
export function ScopeMessages({ messages, children }: { messages: AbstractIntlMessages; children: ReactNode }) {
  const base = useMessages();
  const locale = useLocale();
  const merged = useMemo(() => mergeMessages(base, messages) as AbstractIntlMessages, [base, messages]);
  useEffect(() => remember(messages), [messages]);
  return (
    <NextIntlClientProvider locale={locale} messages={merged}>
      {children}
    </NextIntlClientProvider>
  );
}

// The messages of every part of the site this tab has shown. A host drawn above the parts (the launch's scene, a
// confirmation) draws what a page gave it — the release being added, a question's text — with that page's messages.
let seen: AbstractIntlMessages | null = null;
const listeners = new Set<() => void>();
function remember(messages: AbstractIntlMessages) {
  seen = seen ? (mergeMessages(seen, messages) as AbstractIntlMessages) : messages;
  for (const l of listeners) l();
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const getSeen = () => seen;
const getNone = () => null;

/** For a host above the parts of the site: what it draws for a page can read that page's messages. */
export function PageMessages({ children }: { children: ReactNode }) {
  const extra = useSyncExternalStore(subscribe, getSeen, getNone);
  const base = useMessages();
  const locale = useLocale();
  const merged = useMemo(() => (extra ? (mergeMessages(base, extra) as AbstractIntlMessages) : null), [base, extra]);
  if (!merged) return children;
  return (
    <NextIntlClientProvider locale={locale} messages={merged}>
      {children}
    </NextIntlClientProvider>
  );
}
