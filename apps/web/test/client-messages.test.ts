import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { generate } from "../scripts/client-messages.mjs";
import { mergeMessages, pickMessages } from "../src/i18n/pick-messages";

describe("client messages", () => {
  it("the generated lists match the source (node scripts/client-messages.mjs rewrites them)", () => {
    const file = readFileSync(new URL("../src/i18n/client-messages.gen.ts", import.meta.url), "utf8").replace(/\r\n/g, "\n");
    expect(file).toBe(generate().text);
  }, 60_000);

  const messages = { a: { x: "1", y: "2", yes: "3", sub: { k: "4" } }, b: { z: "5" } };

  it("picks namespaces, subtrees, messages and keys by their start", () => {
    expect(pickMessages(messages, ["b"])).toEqual({ b: { z: "5" } });
    expect(pickMessages(messages, ["a.sub", "a.x"])).toEqual({ a: { sub: { k: "4" }, x: "1" } });
    expect(pickMessages(messages, ["a.y*"])).toEqual({ a: { y: "2", yes: "3" } });
    expect(pickMessages(messages, ["a", "a.x", "missing.key", "a.nope"])).toEqual({ a: messages.a });
  });

  it("lays a part's messages over the ones above", () => {
    expect(mergeMessages({ a: { x: "1" }, b: { z: "5" } }, { a: { y: "2" } })).toEqual({ a: { x: "1", y: "2" }, b: { z: "5" } });
  });
});
