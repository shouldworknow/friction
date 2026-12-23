import { describe, expect, test } from "vite-plus/test";

import {
  actionFor,
  checkShortcut,
  isCharacterShortcut,
  matches,
  type Pressed,
  sameKeys,
} from "./match.ts";

// A key press, with nothing held unless given.
const press = (key: string, held: Partial<Pressed> = {}): Pressed => ({
  key,
  code: "",
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  ...held,
});

describe("a shortcut with a modifier", () => {
  test("matches the platform's own modifier and the key", () => {
    expect(matches(press("k", { metaKey: true }), "Mod+K", true)).toBe(true);
    expect(matches(press("k", { ctrlKey: true }), "Mod+K", false)).toBe(true);
  });

  test("leaves the other platform's modifier alone, such as Ctrl K on a Mac", () => {
    expect(matches(press("k", { ctrlKey: true }), "Mod+K", true)).toBe(false);
    expect(matches(press("k", { metaKey: true }), "Mod+K", false)).toBe(false);
  });

  test("needs exactly the modifiers it names", () => {
    expect(matches(press("k", { metaKey: true, shiftKey: true }), "Mod+K", true)).toBe(false);
    expect(matches(press("K", { metaKey: true, shiftKey: true }), "Shift+Mod+K", true)).toBe(true);
    expect(matches(press("k", { metaKey: true, altKey: true }), "Mod+K", true)).toBe(false);
  });

  test("finds its letter by its place where the layout has no Latin letters", () => {
    expect(matches(press("л", { metaKey: true, code: "KeyK" }), "Mod+K", true)).toBe(true);
    expect(matches(press("л", { metaKey: true, code: "KeyL" }), "Mod+K", true)).toBe(false);
  });

  test("leaves punctuation in a letter's place to itself", () => {
    // Dvorak's ; sits where QWERTY's Z does, and its . where E does.
    expect(matches(press(";", { ctrlKey: true, code: "KeyZ" }), "Mod+Z", false)).toBe(false);
    expect(matches(press(";", { ctrlKey: true, code: "KeyZ" }), "Mod+;", false)).toBe(true);
    expect(matches(press(".", { ctrlKey: true, code: "KeyE" }), "Mod+E", false)).toBe(false);
    // AZERTY's , sits where QWERTY's M does.
    expect(matches(press(",", { ctrlKey: true, code: "KeyM" }), "Mod+M", false)).toBe(false);
  });

  test("leaves AltGr, which holds Ctrl and Alt on Windows, to the characters it types", () => {
    // Polish ł is AltGr and L.
    const altGr = { ctrlKey: true, altKey: true, code: "KeyL" };
    expect(matches(press("ł", altGr), "Mod+L", false)).toBe(false);
  });

  test("finds a letter by the character on a layout that moves letters, such as AZERTY", () => {
    // AZERTY's A sits where QWERTY's Q does.
    expect(matches(press("a", { ctrlKey: true, code: "KeyQ" }), "Mod+A", false)).toBe(true);
    expect(matches(press("q", { ctrlKey: true, code: "KeyA" }), "Mod+A", false)).toBe(false);
  });

  test("matches a named key, such as Enter", () => {
    expect(matches(press("Enter", { metaKey: true }), "Mod+Enter", true)).toBe(true);
    expect(matches(press(" ", { ctrlKey: true }), "Mod+Space", false)).toBe(true);
  });
});

describe("a shortcut of one character", () => {
  test("matches the character typed, whichever keys typed it", () => {
    // ? is Shift and / in the US, and Shift and ß in Germany.
    expect(matches(press("?", { shiftKey: true, code: "Slash" }), "?", true)).toBe(true);
    expect(matches(press("?", { shiftKey: true, code: "Minus" }), "?", true)).toBe(true);
    // / is Shift and 7 in Germany.
    expect(matches(press("/", { shiftKey: true, code: "Digit7" }), "/", false)).toBe(true);
    expect(matches(press("/"), "/", false)).toBe(true);
  });

  test("isn't pressed with a modifier", () => {
    expect(matches(press("?", { metaKey: true, shiftKey: true }), "?", true)).toBe(false);
    expect(matches(press("/", { ctrlKey: true }), "/", false)).toBe(false);
  });

  test("tells a letter from its capital", () => {
    expect(matches(press("j"), "j", true)).toBe(true);
    expect(matches(press("J", { shiftKey: true }), "j", true)).toBe(false);
    expect(matches(press("J", { shiftKey: true }), "Shift+J", true)).toBe(true);
  });

  test("ignores Caps Lock", () => {
    expect(matches(press("J"), "j", true)).toBe(true);
  });
});

test.each([
  ["?", true],
  ["/", true],
  ["j", true],
  ["Shift+J", true],
  ["Mod+K", false],
  ["Alt+K", false],
  ["Escape", false],
  ["ArrowDown", false],
  ["Mod+Enter", false],
])("%s is a shortcut of one character: %s", (keys, character) => {
  expect(isCharacterShortcut(keys)).toBe(character);
});

test("tells when two shortcuts are the same keys", () => {
  expect(sameKeys("Mod+K")).toBe(sameKeys("Mod+k"));
  expect(sameKeys("Shift+Mod+P")).toBe(sameKeys("Mod+Shift+P"));
  expect(sameKeys("j")).not.toBe(sameKeys("Shift+J"));
});

describe("checkShortcut", () => {
  test.each([
    "Mod+K",
    "Shift+Mod+P",
    "Shift+Mod+D",
    "Mod+Enter",
    "Mod+/",
    "?",
    "/",
    "j",
    "Shift+J",
  ])("accepts %s", (keys) => {
    expect(() => checkShortcut(keys)).not.toThrow();
  });

  test.each([
    ["Alt+K", /Alt/],
    ["Mod+Alt+L", /Alt/],
    ["Space", /focus/],
    ["Enter", /focus/],
    ["ArrowDown", /focus/],
    ["Shift+Enter", /focus/],
    ["Ctrl+K", /Ctrl/],
    ["Mod+L", /browser/],
    ["Mod+F", /browser/],
    ["Mod+D", /browser/],
    ["Mod+]", /browser/],
    ["Mod+1", /browser/],
    ["Shift+Mod+T", /browser/],
  ])("refuses %s", (keys, reason) => {
    expect(() => checkShortcut(keys)).toThrow(reason);
  });
});

describe("a component's own keys", () => {
  const actions = [
    [["ArrowDown", "j"], "next"],
    [["Mod+A"], "every"],
  ] as const;
  const on = { mac: false, characterKeys: true };
  const off = { mac: false, characterKeys: false };

  test("find the action for the key pressed", () => {
    expect(actionFor(actions, press("j"), on)).toBe("next");
    expect(actionFor(actions, press("a", { ctrlKey: true }), on)).toBe("every");
    expect(actionFor(actions, press("x"), on)).toBeUndefined();
  });

  test("leave single keys alone while they're off, and keep the rest", () => {
    expect(actionFor(actions, press("j"), off)).toBeUndefined();
    expect(actionFor(actions, press("ArrowDown"), off)).toBe("next");
    expect(actionFor(actions, press("a", { ctrlKey: true }), off)).toBe("every");
  });
});
