import { type Modifier, modifiers, parseShortcut } from "./format.ts";

export type Pressed = Pick<
  KeyboardEvent,
  "key" | "code" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey"
>;

const held: Record<Modifier, keyof Pressed> = {
  Control: "ctrlKey",
  Alt: "altKey",
  Shift: "shiftKey",
  Meta: "metaKey",
};
// Beside fields, the roles whose items a person finds by typing their first letters.
const typing = [
  "input:not([type=checkbox], [type=radio])",
  "textarea",
  "select",
  "[contenteditable]:not([contenteditable=false])",
  ...[
    "application",
    "textbox",
    "searchbox",
    "combobox",
    "listbox",
    "menu",
    "menubar",
    "tree",
    "treegrid",
    "grid",
  ].map((role) => `[role=${role}]`),
].join(", ");

export const isTyping = (target: EventTarget | null): boolean =>
  target instanceof Element && target.closest(typing) !== null;

const latin = /^[a-z]$/iu;
const otherScriptsLetter = /^(?![a-z])\p{L}$/iu;
const typedAs: Record<string, string> = { Space: " " };

const isCharacter = (key: string) => key.length === 1;

export function matches(event: Pressed, keys: string, mac: boolean): boolean {
  const { held: needed, key } = parseShortcut(keys, mac);
  // Some layouts need Shift to type a symbol, such as / on a German keyboard.
  const shiftMayType = isCharacter(key) && !latin.test(key);
  const heldRight = modifiers.every(
    (modifier) =>
      (shiftMayType && modifier === "Shift") || event[held[modifier]] === needed.includes(modifier),
  );
  if (!heldRight) return false;
  if (latin.test(key)) {
    // Either case, as Caps Lock may be on.
    if (latin.test(event.key)) return event.key.toLowerCase() === key.toLowerCase();
    // By place for another script's letter, but not for punctuation, such as Dvorak's ; on Z.
    return otherScriptsLetter.test(event.key) && event.code === `Key${key.toUpperCase()}`;
  }
  return event.key === (typedAs[key] ?? key);
}

export function sameKeys(keys: string): string {
  const { held: needed, key } = parseShortcut(keys, false);
  return [...modifiers.filter((modifier) => needed.includes(modifier)), key.toLowerCase()].join(
    "+",
  );
}

const browserKeys = new Set("acdefghjlmnopqrtuvwxyz,[]=-+0123456789");
const browserShiftKeys = new Set("abcdeijkmnprtvwz[]");

export function checkShortcut(keys: string): void {
  const { held: needed, key } = parseShortcut(keys, false);
  if (needed.includes("Alt")) {
    throw new Error(`"${keys}" holds Alt, which types characters on many layouts: use Mod.`);
  }
  if (!needed.includes("Control") && !needed.includes("Meta")) {
    throw new Error(
      `"${keys}" belongs to what has focus, such as a list: handle it there, or add Mod.`,
    );
  }
  if (!isCharacter(key) && key !== "Enter") {
    throw new Error(`"${keys}" moves or deletes in a field: choose a character, or Enter.`);
  }
  const reserved = needed.includes("Shift") ? browserShiftKeys : browserKeys;
  if (reserved.has(key.toLowerCase())) {
    throw new Error(`"${keys}" is the browser's own, which people rely on: choose other keys.`);
  }
}

export function actionFor<Action>(
  actions: readonly (readonly [keys: readonly string[], action: Action])[],
  event: Pressed,
  mac: boolean,
): Action | undefined {
  return actions.find(([keys]) => keys.some((each) => matches(event, each, mac)))?.[1];
}
