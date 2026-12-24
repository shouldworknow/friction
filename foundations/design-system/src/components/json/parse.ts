/**
 * A JSON value as written: objects keep their keys in order, repeats
 * included, and numbers and strings keep their source, so nothing changes in
 * the reading, such as an identifier too long for a JavaScript number.
 */
export type JsonNode =
  | { kind: "object"; entries: { key: string; value: JsonNode }[] }
  | { kind: "array"; items: JsonNode[] }
  | { kind: "string"; source: string; value: string }
  | { kind: "number" | "boolean" | "null"; source: string };

// Deeper than any captured value, and shallow enough not to overflow.
const deepest = 256;

const literals = { true: "boolean", false: "boolean", null: "null" } as const;
const number = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
const escaped = new Set(['"', "\\", "/", "b", "f", "n", "r", "t"]);
const hex = /^[\da-fA-F]{4}$/;
const space = /[ \t\n\r]*/y;

class Invalid extends Error {}

/** Reads JSON as written, or null if the text isn't JSON. */
export function parseJson(text: string): JsonNode | null {
  try {
    const reader = new Reader(text);
    const node = reader.value(0);
    reader.skipSpace();
    if (!reader.atEnd()) throw new Invalid();
    return node;
  } catch (error) {
    if (error instanceof Invalid) return null;
    throw error;
  }
}

class Reader {
  readonly text: string;
  #at = 0;

  constructor(text: string) {
    this.text = text;
  }

  atEnd(): boolean {
    return this.#at === this.text.length;
  }

  skipSpace(): void {
    this.#match(space);
  }

  value(depth: number): JsonNode {
    if (depth > deepest) throw new Invalid();
    this.skipSpace();
    const next = this.text[this.#at];
    if (next === "{") return this.#object(depth);
    if (next === "[") return this.#array(depth);
    if (next === '"') return this.#string();
    return this.#scalar();
  }

  #object(depth: number): JsonNode {
    const entries = this.#sequence("}", () => {
      this.skipSpace();
      const { value: key } = this.#string();
      this.skipSpace();
      this.#expect(":");
      return { key, value: this.value(depth + 1) };
    });
    return { kind: "object", entries };
  }

  #array(depth: number): JsonNode {
    return { kind: "array", items: this.#sequence("]", () => this.value(depth + 1)) };
  }

  // The members between an opening bracket and `close`, separated by commas.
  #sequence<Member>(close: "}" | "]", member: () => Member): Member[] {
    this.#at += 1;
    this.skipSpace();
    if (this.#take(close)) return [];
    const members = [member()];
    for (;;) {
      this.skipSpace();
      if (this.#take(close)) return members;
      this.#expect(",");
      members.push(member());
    }
  }

  #string(): { kind: "string"; source: string; value: string } {
    const start = this.#at;
    this.#expect('"');
    // Character by character, since a pattern overflows on long strings.
    while (!this.#take('"')) this.#character();
    const source = this.text.slice(start, this.#at);
    // The source is valid JSON, so the platform decodes its escapes.
    const value: unknown = JSON.parse(source);
    if (typeof value !== "string") throw new Invalid();
    return { kind: "string", source, value };
  }

  // One character of a string, or an escape: never a control character.
  #character(): void {
    const next = this.text[this.#at];
    if (next === undefined || next < " ") throw new Invalid();
    this.#at += 1;
    if (next !== "\\") return;
    const kind = this.text[this.#at] ?? "";
    if (escaped.has(kind)) {
      this.#at += 1;
    } else if (kind === "u" && hex.test(this.text.slice(this.#at + 1, this.#at + 5))) {
      this.#at += 5;
    } else {
      throw new Invalid();
    }
  }

  #scalar(): JsonNode {
    for (const [literal, kind] of Object.entries(literals)) {
      if (this.text.startsWith(literal, this.#at)) {
        this.#at += literal.length;
        return { kind, source: literal };
      }
    }
    return { kind: "number", source: this.#match(number) };
  }

  #match(pattern: RegExp): string {
    pattern.lastIndex = this.#at;
    const found = pattern.exec(this.text);
    if (found === null || (found[0] === "" && pattern !== space)) throw new Invalid();
    this.#at += found[0].length;
    return found[0];
  }

  #take(character: string): boolean {
    if (this.text[this.#at] !== character) return false;
    this.#at += 1;
    return true;
  }

  #expect(character: string): void {
    if (!this.#take(character)) throw new Invalid();
  }
}
