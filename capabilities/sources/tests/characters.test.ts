import { expect, test } from "vite-plus/test";
import { excerptAround, prefix, shorten, startsCharacter } from "../core/characters.ts";

test("a prefix leaves out a character that doesn't fit whole", () => {
  expect(prefix("ab🐝", 3)).toBe("ab");
  expect(prefix("ab🐝", 4)).toBe("ab🐝");
});

test("only text over the limit is shortened", () => {
  expect(shorten("abcd", 4)).toBe("abcd");
  expect(shorten("abcde", 4)).toBe("abc…");
});

test("the second half of a character doesn't start one", () => {
  expect(startsCharacter("🐝a", 1)).toBe(false);
  expect(startsCharacter("🐝a", 2)).toBe(true);
});

function excerpt(text: string, needle: RegExp, limit: number) {
  const match = needle.exec(text);
  return match && excerptAround(text, match, limit);
}

test("an excerpt centers on its match", () => {
  expect(excerpt("0123456789", /5/, 5)).toBe("34567");
});

test("an excerpt near either end is as long as one in the middle", () => {
  expect(excerpt("0123456789", /0/, 5)).toBe("01234");
  expect(excerpt("0123456789", /9/, 5)).toBe("56789");
});

test("an excerpt leaves out characters cut in half at its ends", () => {
  expect(excerpt("🐝🐝a🐝🐝", /a/, 7)).toBe("🐝a🐝");
});
