export const modifiers = ["Control", "Alt", "Shift", "Meta"] as const;
export type Modifier = (typeof modifiers)[number];

const appleSymbols: Record<Modifier, string> = {
  Control: "⌃",
  Alt: "⌥",
  Shift: "⇧",
  Meta: "⌘",
};
const names: Record<Modifier, string> = {
  Control: "Ctrl",
  Alt: "Alt",
  Shift: "Shift",
  Meta: "Win",
};
const keyNames: Record<string, string> = {
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
  Enter: "↵",
  Escape: "Esc",
  Space: "Space",
  Tab: "Tab",
  Backspace: "Backspace",
  Delete: "Del",
};
const appleKeyNames: Record<string, string> = { Tab: "⇥", Backspace: "⌫", Delete: "⌦" };

export const namedKeys: readonly string[] = Object.keys(keyNames);

const isModifier = (part: string): part is Modifier =>
  (modifiers as readonly string[]).includes(part);

export function parseShortcut(keys: string, mac: boolean) {
  // A final "+" is the plus key, as in "Mod++".
  const parts = keys
    .split(/\+(?!$)/u)
    .map((part) => (part === "Mod" ? (mac ? "Meta" : "Control") : part));
  const key = parts.at(-1) ?? "";
  const held = parts.slice(0, -1);
  const unknown = held.find((part) => !isModifier(part));
  if (unknown !== undefined) {
    throw new Error(
      `"${unknown}" in "${keys}" isn't a modifier: use Mod, Control, Alt, Shift or Meta.`,
    );
  }
  const platformOrder: readonly Modifier[] = mac
    ? ["Control", "Alt", "Shift", "Meta"]
    : ["Control", "Shift", "Alt", "Meta"];
  const sorted = platformOrder.filter((modifier) => held.includes(modifier));
  return { held: sorted, key };
}

export function shortcutKeys(keys: string, mac: boolean): string[] {
  const { held, key } = parseShortcut(keys, mac);
  const name =
    (mac ? appleKeyNames[key] : undefined) ??
    keyNames[key] ??
    (key.length === 1 ? key.toUpperCase() : key);
  const shown = held.map((modifier) => (mac ? appleSymbols : names)[modifier]);
  return [...shown, name];
}

export function ariaKeyShortcuts(keys: string, mac: boolean): string {
  const { held, key } = parseShortcut(keys, mac);
  const ordered = modifiers.filter((modifier) => held.includes(modifier));
  return [...ordered, key.length === 1 ? key.toUpperCase() : key].join("+");
}

const spokenModifiers: Record<Modifier, [apple: string, other: string]> = {
  Control: ["Control", "Control"],
  Alt: ["Option", "Alt"],
  Shift: ["Shift", "Shift"],
  Meta: ["Command", "Windows"],
};
const spokenKeys: Record<string, string> = {
  ArrowUp: "Up arrow",
  ArrowDown: "Down arrow",
  ArrowLeft: "Left arrow",
  ArrowRight: "Right arrow",
};

export function spokenShortcut(keys: string, mac: boolean): string {
  const { held, key } = parseShortcut(keys, mac);
  const said = held.map((modifier) => spokenModifiers[modifier][mac ? 0 : 1]);
  return [...said, spokenKeys[key] ?? (key.length === 1 ? key.toUpperCase() : key)].join(" ");
}
