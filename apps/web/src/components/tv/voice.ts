"use client";

import { useEffect, useRef, useState } from "react";

/** The browser's speech recognition (Web Speech API), as far as it is used here; TypeScript's DOM types lack it. */
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: SpeechRecognitionEvent) => void) | null;
  onerror: ((e: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
}
type RecognitionCtor = new () => Recognition;

const recognition = (): RecognitionCtor | null => {
  if (typeof window === "undefined") return null;
  const w = window as Window & { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

/** The interface's language as a region's (Safari recognises "ru-RU", not "ru"). */
const SPEECH_LANG: Record<string, string> = {
  en: "en-US",
  uk: "uk-UA",
  ru: "ru-RU",
  de: "de-DE",
  es: "es-ES",
  fr: "fr-FR",
  "pt-BR": "pt-BR",
  it: "it-IT",
  pl: "pl-PL",
  tr: "tr-TR",
};

export type VoiceFailure = "denied" | "noMic" | "unavailable" | "failed";

/** Why recognition stopped, by the error's code: the user refused the microphone, there is none, or no service. */
const FAILURE: Record<string, VoiceFailure> = {
  "not-allowed": "denied",
  "audio-capture": "noMic",
  // A Chromium without Google's service (Opera, Brave, an embedded browser) and a lost connection say "network".
  network: "unavailable",
  "service-not-allowed": "unavailable",
  "language-not-supported": "unavailable",
};

/**
 * Speech to text in the browser — Chrome, Edge and Safari have it, Firefox doesn't (`supported`). The words come as
 * they are heard (`onText`, the whole phrase so far) and once more when the phrase ends (`onEnd`); `onError` says why
 * nothing came: `denied` — the microphone refused, `noMic` — none found, `unavailable` — no recognition service,
 * `failed` — nothing heard. For a component that renders only in the browser (`supported` is read at once).
 */
export function useVoice({
  locale,
  onText,
  onEnd,
  onError,
}: {
  locale: string;
  onText: (text: string) => void;
  onEnd: (text: string) => void;
  onError: (why: VoiceFailure) => void;
}) {
  const [supported] = useState(() => Boolean(recognition()));
  const [listening, setListening] = useState(false);
  const current = useRef<Recognition | null>(null);
  const on = useRef({ onText, onEnd, onError });
  on.current = { onText, onEnd, onError };
  useEffect(() => () => current.current?.abort(), []);

  const start = () => {
    const Ctor = recognition();
    if (!Ctor || current.current) return;
    const r = new Ctor();
    r.lang = SPEECH_LANG[locale] ?? locale;
    r.interimResults = true;
    r.continuous = false;
    r.maxAlternatives = 1;
    let text = "";
    let failed = false;
    r.onresult = (e) => {
      let heard = "";
      for (let i = 0; i < e.results.length; i++) heard += e.results[i]?.[0]?.transcript ?? "";
      text = heard.trim();
      if (text) on.current.onText(text);
    };
    r.onerror = (e) => {
      failed = true;
      if (e.error !== "aborted") on.current.onError(FAILURE[e.error] ?? "failed");
    };
    r.onend = () => {
      current.current = null;
      setListening(false);
      if (failed) return;
      if (text) on.current.onEnd(text);
      else on.current.onError("failed");
    };
    current.current = r;
    setListening(true);
    try {
      r.start();
    } catch {
      current.current = null;
      setListening(false);
      on.current.onError("failed");
    }
  };
  const stop = () => current.current?.stop();
  return { supported, listening, start, stop };
}
