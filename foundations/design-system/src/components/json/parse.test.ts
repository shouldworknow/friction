import { describe, expect, test } from "vite-plus/test";

import { parseJson } from "./parse.ts";

describe("parseJson", () => {
  test("keeps an object's keys in their written order, repeats included", () => {
    expect(parseJson('{"b": 1, "2": 2, "a": 3, "a": 4}')).toMatchObject({
      kind: "object",
      entries: [{ key: "b" }, { key: "2" }, { key: "a" }, { key: "a" }],
    });
  });

  test.each(["12345678901234567890", "1.50", "-0", "1e3", "2.5E-7", "0"])(
    "keeps the number %s as written",
    (number) => {
      expect(parseJson(number)).toEqual({ kind: "number", source: number });
    },
  );

  test("keeps a string as written, and what it says", () => {
    expect(parseJson(String.raw`"caf\u00e9\n\"ok\""`)).toEqual({
      kind: "string",
      source: String.raw`"caf\u00e9\n\"ok\""`,
      value: 'café\n"ok"',
    });
  });

  test("reads literals and nested values, around whitespace", () => {
    expect(parseJson(' \n[true, null, {"a": [false]}, []] \t')).toEqual({
      kind: "array",
      items: [
        { kind: "boolean", source: "true" },
        { kind: "null", source: "null" },
        {
          kind: "object",
          entries: [
            { key: "a", value: { kind: "array", items: [{ kind: "boolean", source: "false" }] } },
          ],
        },
        { kind: "array", items: [] },
      ],
    });
  });
});

describe("parseJson's limits", () => {
  test.each([
    "",
    "{a: 1}",
    "[1,]",
    '{"a": 1,}',
    "01",
    "1.",
    ".5",
    "+1",
    "NaN",
    String.raw`"\x"`,
    '"unterminated',
    '"tab\there"',
    "1 2",
    "[1",
    '{"a" 1}',
    "tru",
  ])("isn't fooled by %j", (text) => {
    expect(parseJson(text)).toBeNull();
  });

  test("reads strings of millions of characters, escaped or not", () => {
    const plain = `"${"a".repeat(10_000_000)}"`;
    const escaped = `"${String.raw`\n`.repeat(5_000_000)}"`;
    expect(parseJson(plain)).toMatchObject({ kind: "string" });
    expect(parseJson(escaped)).toMatchObject({ kind: "string", value: "\n".repeat(5_000_000) });
  });

  test("gives up, rather than overflowing, on very deep nesting", () => {
    expect(parseJson("[".repeat(10_000) + "]".repeat(10_000))).toBeNull();
  });
});
