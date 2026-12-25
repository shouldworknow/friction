export type Passage = {
  readonly text: string;
  readonly originalPosition: (index: number) => number;
};

const stringsAndScalars =
  /"((?:[^"\\]|\\(?:u[\da-fA-F]{4}|[^u]))*)(?:"|(?:\\(?:u[\da-fA-F]{0,3})?)?$)|[^\s,:[\]{}"]+/g;

export function* jsonPassages(json: string): Generator<Passage> {
  for (const { 0: value, 1: characters, index } of json.matchAll(stringsAndScalars)) {
    if (characters === undefined) yield { text: value, originalPosition: (at) => index + at };
    else yield jsonString(`"${characters}"`, index);
  }
}

export function jsonString(encoded: string, start: number): Passage {
  return {
    text: String(JSON.parse(encoded)),
    originalPosition: (index) => start + encodedPosition(encoded, index),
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
