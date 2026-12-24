import { describe, expect, test } from "vite-plus/test";

import { ariaKeyShortcuts, shortcutKeys, spokenShortcut } from "./format.ts";

describe("shortcutKeys", () => {
  test.each([
    ["Mod+K", true, ["⌘", "K"]],
    ["Mod+K", false, ["Ctrl", "K"]],
    ["Shift+Mod+P", true, ["⇧", "⌘", "P"]],
    ["Shift+Mod+P", false, ["Ctrl", "Shift", "P"]],
    ["Alt+ArrowUp", true, ["⌥", "↑"]],
    ["Escape", false, ["Esc"]],
    ["Enter", true, ["↵"]],
    ["Mod+Space", true, ["⌘", "Space"]],
    ["Shift+Tab", false, ["Shift", "Tab"]],
    ["Shift+Tab", true, ["⇧", "⇥"]],
    ["Backspace", false, ["Backspace"]],
    ["Mod+Backspace", true, ["⌘", "⌫"]],
    ["Mod++", false, ["Ctrl", "+"]],
    ["Mod+k", true, ["⌘", "K"]],
  ])("%s on a Mac (%s) shows the keys %j", (keys, mac, shown) => {
    expect(shortcutKeys(keys, mac)).toEqual(shown);
  });
});

test("refuses a modifier it doesn't know, rather than drop it", () => {
  expect(() => shortcutKeys("Ctrl+K", false)).toThrow(/Ctrl/);
  expect(() => shortcutKeys("Cmd+K", true)).toThrow(/Cmd/);
});

describe("ariaKeyShortcuts", () => {
  test.each([
    ["Mod+K", true, "Meta+K"],
    ["Mod+K", false, "Control+K"],
    ["Shift+Mod+P", false, "Control+Shift+P"],
    ["Escape", true, "Escape"],
    ["Mod+Space", false, "Control+Space"],
  ])("%s on a Mac (%s) is %s", (keys, mac, aria) => {
    expect(ariaKeyShortcuts(keys, mac)).toBe(aria);
  });
});

describe("spokenShortcut", () => {
  test.each([
    ["Mod+K", true, "Command K"],
    ["Mod+K", false, "Control K"],
    ["Alt+ArrowUp", true, "Option Up arrow"],
    ["Escape", false, "Escape"],
    ["Shift+Tab", false, "Shift Tab"],
    ["Mod+Backspace", true, "Command Backspace"],
  ])("%s on a Mac (%s) is said as %s", (keys, mac, spoken) => {
    expect(spokenShortcut(keys, mac)).toBe(spoken);
  });
});
