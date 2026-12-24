/** Text to search, and where each of its characters is in the text it came from. */
export type Passage = { text: string; positionOf: (index: number) => number };

// Matches a string, or a number, boolean or null. A JSON text cut short can
// end inside a string, even in an escape, which the match then leaves out.
const values =
  /"((?:[^"\\]|\\(?:u[\da-fA-F]{4}|[^u]))*)(?:"|(?:\\(?:u[\da-fA-F]{0,3})?)?$)|[^\s,:[\]{}"]+/g;

/** Each key and value in a JSON text, which can be cut short. */
export function* jsonPassages(json: string): Generator<Passage> {
  for (const { 0: value, 1: characters, index } of json.matchAll(values)) {
    if (characters === undefined) yield { text: value, positionOf: (at) => index + at };
    else yield jsonString(`"${characters}"`, index);
  }
}

/** A JSON string's text, given where the string starts in the text around it. */
export function jsonString(encoded: string, start: number): Passage {
  return {
    text: String(JSON.parse(encoded)),
    positionOf: (index) => start + encodedPosition(encoded, index),
  };
}

function encodedPosition(encoded: string, index: number) {
  let position = 1;
  for (let i = 0; i < index; i++) {
    if (encoded[position] !== "\\") position += 1;
    else position += encoded[position + 1] === "u" ? 6 : 2;
  }
  return position;
}
