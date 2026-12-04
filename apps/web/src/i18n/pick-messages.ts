type Messages = Record<string, unknown>;

const isTree = (v: unknown): v is Messages => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * The part of a catalogue the given paths name: "ns" (a namespace), "ns.sub" (a subtree or a message), or "ns.sub.pre*"
 * (the keys of ns.sub whose names start with "pre"). A path the catalogue lacks is skipped.
 */
export function pickMessages(messages: Messages, paths: readonly string[]): Messages {
  const out: Messages = {};
  for (const path of paths) {
    const prefix = path.endsWith("*");
    const segments = (prefix ? path.slice(0, -1) : path).split(".");
    const start = prefix ? (segments.pop() ?? "") : null;
    let src: unknown = messages;
    let dst = out;
    let ok = true;
    for (const [i, seg] of segments.entries()) {
      if (!isTree(src) || !Object.hasOwn(src, seg)) {
        ok = false;
        break;
      }
      const next = src[seg];
      if (i === segments.length - 1 && start === null) {
        dst[seg] = next;
        ok = false;
        break;
      }
      if (!isTree(next)) {
        ok = false;
        break;
      }
      // Already given whole by an earlier path.
      if (dst[seg] === next) {
        ok = false;
        break;
      }
      if (!isTree(dst[seg])) dst[seg] = {};
      dst = dst[seg] as Messages;
      src = next;
    }
    if (!ok || start === null || !isTree(src)) continue;
    for (const [k, v] of Object.entries(src)) if (k.startsWith(start)) dst[k] = v;
  }
  return out;
}

/** `extra` laid over `base`, subtrees merged. */
export function mergeMessages(base: Messages, extra: Messages): Messages {
  const out: Messages = { ...base };
  for (const [k, v] of Object.entries(extra)) {
    const b = out[k];
    out[k] = isTree(b) && isTree(v) && b !== v ? mergeMessages(b, v) : v;
  }
  return out;
}
