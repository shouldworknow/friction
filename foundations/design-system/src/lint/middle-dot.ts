// Written as an escape, so this file passes its own rule.
const middleDot = "\u00B7";

export const middleDotMessage =
  "Avoid the middle dot: say how the parts relate in words, such as “Finished in 18 steps”, or set them apart with space.";

/** Where each middle dot is in a file's text, as offsets, comments and all. */
export function middleDots(text: string): number[] {
  const offsets: number[] = [];
  for (let at = text.indexOf(middleDot); at !== -1; at = text.indexOf(middleDot, at + 1)) {
    offsets.push(at);
  }
  return offsets;
}
