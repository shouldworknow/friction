import { type Modifier, modifiers, parseShortcut } from "./format.ts";

/** What a key press says about itself, as a `KeyboardEvent` does. */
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
// Where a person types, or finds an item by its first letters, so a single
// key is theirs.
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

/** Whether a key pressed there is a person's to type, such as in a field, rather than a shortcut's. */
export const isTyping = (target: EventTarget | null): boolean =>
  target instanceof Element && target.closest(typing) !== null;

const latin = /^[a-z]$/iu;
// A letter of another script, such as Cyrillic, typed where a layout has no Latin letters.
const otherLetter = /^(?![a-z])\p{L}$/iu;
// Named keys whose `key` isn't their name.
const typed: Record<string, string> = { Space: " " };

// Whether a key is a character a person types, rather than a named key such as Enter.
const isCharacter = (key: string) => key.length === 1;

/**
 * Whether a key press is a shortcut, such as "Mod+K" or "?". A letter
 * matches the letter typed, or the key in its place where the layout has no
 * Latin letters. Any other character matches as typed, with or without
 * Shift, which some layouts need for it, such as ? or /.
 */
export function matches(event: Pressed, keys: string, mac: boolean): boolean {
  const { held: needed, key } = parseShortcut(keys, mac);
  const symbol = isCharacter(key) && !latin.test(key);
  const heldRight = modifiers.every(
    (modifier) =>
      (symbol && modifier === "Shift") || event[held[modifier]] === needed.includes(modifier),
  );
  if (!heldRight) return false;
  // A letter is the same in either case, since Shift, held or not, is
  // already checked, and Caps Lock doesn't count.
  if (latin.test(key)) {
    if (latin.test(event.key)) return event.key.toLowerCase() === key.toLowerCase();
    // Only another script's letter: punctuation in a letter's place, such
    // as Dvorak's ; where QWERTY has Z, is a key of its own.
    return otherLetter.test(event.key) && event.code === `Key${key.toUpperCase()}`;
  }
  return event.key === (typed[key] ?? key);
}

/**
 * Whether a shortcut is a character on its own, perhaps with Shift, such as
 * "?" or "j", which a person could press while meaning to type it.
 */
export function isCharacterShortcut(keys: string): boolean {
  const { held: needed, key } = parseShortcut(keys, false);
  return isCharacter(key) && needed.every((modifier) => modifier === "Shift");
}

/**
 * The same keys written the same way, such as "Mod+K" and "Mod+k", to tell
 * when two shortcuts clash.
 */
export function sameKeys(keys: string): string {
  const { held: needed, key } = parseShortcut(keys, false);
  return [...modifiers.filter((modifier) => needed.includes(modifier)), key.toLowerCase()].join(
    "+",
  );
}

// The browser's own, with ⌘ or Ctrl alone, or with Shift too, which people
// rely on wherever they are: such as finding, the address bar, tabs, history
// and zoom.
const browserKeys = new Set("dfghjlnpqrtw[]=-+0123456789");
const browserShiftKeys = new Set("nrtw");

/**
 * Refuses keys that can't work from anywhere on the page: a key it doesn't
 * know, Alt or Option, which type characters on many layouts, such as ł or
 * @, a named key, such as Enter or an arrow, without ⌘ or Ctrl, which
 * belongs to what has focus, and the browser's own, such as ⌘L or ⌘F.
 */
export function checkShortcut(keys: string): void {
  const { held: needed, key } = parseShortcut(keys, false);
  const mod = needed.includes("Control") || needed.includes("Meta");
  const reserved = needed.includes("Shift") ? browserShiftKeys : browserKeys;
  if (mod && reserved.has(key.toLowerCase())) {
    throw new Error(`"${keys}" is the browser's own, which people rely on: choose other keys.`);
  }
  if (needed.includes("Alt")) {
    throw new Error(`"${keys}" holds Alt, which types characters on many layouts: use Mod.`);
  }
  if (!isCharacter(key) && !needed.includes("Control") && !needed.includes("Meta")) {
    throw new Error(
      `"${keys}" belongs to what has focus, such as a list: handle it there, or add Mod.`,
    );
  }
}

/**
 * The action for a key press, among a component's own, such as a list's
 * arrow keys. Single keys, such as j, count only while they're on.
 */
export function actionFor<Action>(
  actions: readonly (readonly [keys: readonly string[], action: Action])[],
  event: Pressed,
  { mac, characterKeys }: { mac: boolean; characterKeys: boolean },
): Action | undefined {
  return actions.find(([keys]) =>
    keys.some((each) => (characterKeys || !isCharacterShortcut(each)) && matches(event, each, mac)),
  )?.[1];
}
