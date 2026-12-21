import { describe, expect, test } from "vite-plus/test";

import { ariaKeyShortcuts, shortcutLabel, spokenShortcut } from "./format.ts";

describe("shortcutLabel", () => {
  test.each([
    ["Mod+K", true, "⌘K"],
    ["Mod+K", false, "Ctrl K"],
    ["Shift+Mod+P", true, "⇧⌘P"],
    ["Shift+Mod+P", false, "Ctrl Shift P"],
    ["Alt+ArrowUp", true, "⌥↑"],
    ["Escape", false, "Esc"],
    ["Enter", true, "↵"],
  ])("%s on a Mac (%s) reads as %s", (keys, mac, label) => {
    expect(shortcutLabel(keys, mac)).toBe(label);
  });
});

describe("ariaKeyShortcuts", () => {
  test.each([
    ["Mod+K", true, "Meta+K"],
    ["Mod+K", false, "Control+K"],
    ["Shift+Mod+P", false, "Control+Shift+P"],
    ["Escape", true, "Escape"],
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
  ])("%s on a Mac (%s) is said as %s", (keys, mac, spoken) => {
    expect(spokenShortcut(keys, mac)).toBe(spoken);
  });
});
