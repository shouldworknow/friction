import { expect, test } from "vite-plus/test";

import { drawnKey } from "./drawn.ts";
import { namedKeys, shortcutKeys } from "./format.ts";

test.each(namedKeys)("draws each symbol of Control+Alt+Shift+Meta+%s on a Mac", (key) => {
  const symbols = shortcutKeys(`Control+Alt+Shift+Meta+${key}`, true).filter(
    (cap) => !/^[A-Za-z0-9]+$/u.test(cap),
  );
  expect(symbols.filter((symbol) => drawnKey(symbol) === undefined)).toEqual([]);
});

test("draws forward delete as backspace's mirror", () => {
  expect(drawnKey("⌦")).toEqual({ ...drawnKey("⌫"), mirrored: true });
});

test("leaves letters and other keys in type", () => {
  for (const cap of ["K", "Esc", "]", "+"]) expect(drawnKey(cap)).toBeUndefined();
});
