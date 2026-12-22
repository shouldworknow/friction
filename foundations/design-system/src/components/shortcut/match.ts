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
const latin = /^[a-z]$/iu;
// Named keys whose `key` isn't their name.
const typed: Record<string, string> = { Space: " " };

// Whether a key is a character a person types, rather than a named key such as Enter.
const isCharacter = (key: string) => key.length === 1;

/**
 * Whether a key press is a shortcut, such as "Mod+K" or "?". A letter
 * matches the letter typed, or the key in its place where the layout has no
 * Latin letters or Option turns it into another character. Any other
 * character matches as typed, with or without Shift, which some layouts need
 * for it, such as ? or /.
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
    return latin.test(event.key)
      ? event.key.toLowerCase() === key.toLowerCase()
      : event.code === `Key${key.toUpperCase()}`;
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
