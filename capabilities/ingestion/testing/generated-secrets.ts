import { hash } from "node:crypto";
import * as Schema from "effect/Schema";
import { redactSession } from "../operations/redaction/index.ts";
import { blocks, data, findNothing, text } from "./masking.ts";

type Input = ReturnType<typeof text>;

const letters = "abcxyzABCXYZ0189_-";
const wordlike = `${letters}./+=~`;
const line = `${wordlike}!#%&*,:;<>?@^|$()[]{}'\`"\\ é漢🔐ß`;
const without = (characters: string, excluded: string) =>
  Array.from(characters)
    .filter((character) => !excluded.includes(character))
    .join("");

type Identification = { place: string; characters: string; identify: (secret: string) => Input };

/** Ways for a session to reveal that a value is secret, with the characters each can hold. */
export const identifications: Identification[] = [
  { place: "a field", characters: `${line}\n\t`, identify: (secret) => data({ apiKey: secret }) },
  {
    place: "a list in a credential field",
    characters: `${line}\n\t`,
    identify: (secret) => data({ credentials: [{ other: secret }] }),
  },
  {
    place: "a named header",
    characters: `${line}\n\t`,
    identify: (secret) => data([{ value: secret, name: "X-API-Key" }]),
  },
  {
    place: "JSON in a message",
    characters: `${line}\n\t`,
    identify: (secret) => text(`Sent {"id":7,"password":${JSON.stringify(secret)}} twice`),
  },
  {
    place: "encoded JSON in a message",
    characters: `${line}\n\t`,
    identify: (secret) => text(`Sent ${encodeTwice({ password: secret })} twice`),
  },
  {
    place: "JSON split over two blocks",
    characters: `${line}\n\t`,
    identify: (secret) => blocks('{"name":"Authorization",', `"value":${JSON.stringify(secret)}}`),
  },
  // Escapes in a quoted value aren't decoded, so a copy without them stays visible.
  {
    place: "double quotes",
    characters: without(line, '"\\'),
    identify: (secret) => text(`Set password="${secret}" now`),
  },
  {
    place: "single quotes",
    characters: without(line, "'"),
    identify: (secret) => text(`Set 'password': '${secret}' now`),
  },
  {
    place: "backticks",
    characters: without(line, "`"),
    identify: (secret) => text(`Set password: \`${secret}\` now`),
  },
  {
    place: "an assignment",
    characters: wordlike,
    identify: (secret) => text(`token=${secret} set`),
  },
  {
    place: "a command option",
    characters: wordlike,
    identify: (secret) => text(`mysql --password ${secret} --user demo`),
  },
  // A name followed by a colon or an equals sign starts the next assignment.
  {
    place: "a quoted header",
    characters: without(line, '"\\:='),
    identify: (secret) => text(`curl -H "X-API-Key: ${secret}" localhost`),
  },
  {
    place: "a Bearer token",
    characters: without(wordlike, "="),
    identify: (secret) => text(`Authorization: Bearer ${secret}\nRetry`),
  },
  {
    place: "the block after its label",
    characters: without(wordlike, "="),
    identify: (secret) => blocks("Authorization: Bearer", secret, "Retry"),
  },
  {
    place: "a request's cookie",
    characters: wordlike,
    identify: (secret) => text(`Cookie: sid=${secret}; theme=dark\nRetry`),
  },
  {
    place: "a response's cookie",
    characters: wordlike,
    identify: (secret) => text(`Set-Cookie: sid=${secret}; Path=/; Secure\nRetry`),
  },
  {
    place: "a login in a link",
    characters: without(wordlike, "/"),
    identify: (secret) => text(`Open postgres://demo:${secret}@db.invalid/main`),
  },
  {
    place: "a signed link",
    characters: wordlike,
    identify: (secret) => text(`Open /report?sig=${encodeURIComponent(secret)}&v=2`),
  },
];

/** Repeats a secret in every form that masking has to recognize. */
export function repeat(secret: string): Input[] {
  const sentence = `Saw ${secret} there`;
  return [
    text(sentence),
    text(`Saw prefix${secret}suffix there`),
    text(`Saw \`${secret}\` there`),
    data({ note: secret, list: [[sentence]] }),
    data({ [secret]: 1, [sentence]: { [secret]: 2 } }),
    text(`Got {"note":${escapeAll(secret)},"id":7} back`),
    text(`Got {${escapeAll(sentence)}:7} back`),
    text(`Got ${encodeTwice([sentence, { [secret]: secret }])} back`),
    data({ body: JSON.stringify({ note: secret }) }),
    blocks("Before", ...sentence.split("\n"), "after"),
    blocks('{"note":', `${escapeAll(sentence)}}`),
    blocks(...sentence.split("\n")),
    text(`[1,\nGot {"note":${escapeAll(secret)}}\nand ${secret}`),
  ];
}

const encodeTwice = (value: unknown) => JSON.stringify(JSON.stringify(value));

function escapeAll(value: string) {
  const escaped = Array.from({ length: value.length }, (_, index) =>
    value.charCodeAt(index).toString(16).padStart(4, "0"),
  );
  return `"${escaped.map((code) => String.raw`\u${code}`).join("")}"`;
}

/** Makes up a secret of 4 to 12 characters. The same seed gives the same secret. */
export function generateSecret(characters: string, seed: string) {
  const [length = 0, ...bytes] = hash("sha256", seed, "buffer");
  const available = Array.from(characters);
  // Letters at both ends keep trailing punctuation and spaces from being read as the sentence's own.
  const middle = bytes
    .slice(2, 4 + (length % 9))
    .map((byte) => available[byte % available.length])
    .join("");
  const [first = 0, last = 0] = bytes;
  return `${letters.charAt(first % 16)}${middle}${letters.charAt(last % 16)}`;
}

/** Masks a session that repeats a secret before and after revealing it, and lists what still shows it. */
export async function findVisible(secret: string, identified: Input) {
  const inputs = [...repeat(secret), identified, ...repeat(secret)];
  const { records } = await redactSession(inputs, findNothing);
  if (records.length !== inputs.length) throw new Error("Missing masked text");
  return records.flatMap(({ preview, redactions }, index) => {
    const kind = inputs[index]?.kind ?? "text";
    const shown = [...readings({ kind, input: preview }), JSON.stringify(redactions)];
    return shown.some((reading) => reading.includes(secret)) ? [{ secret, preview }] : [];
  });
}

/** Reads a text as it is and with each level of JSON escapes undone, since any could show a secret. */
export function readings({ kind, input }: Input) {
  const found = kind === "result" ? [input, joinBlocks(input)] : [input];
  let encoded = input;
  let decoded = unescape(input);
  while (decoded !== encoded) {
    found.push(decoded);
    encoded = decoded;
    decoded = unescape(encoded);
  }
  return found;
}

const decodeResult = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({ content: Schema.Array(Schema.Struct({ text: Schema.String })) }),
  ),
);

function joinBlocks(result: string) {
  return decodeResult(result)
    .content.map((block) => block.text)
    .join("\n");
}

const controls = new Map([
  ["n", "\n"],
  ["t", "\t"],
  ["r", "\r"],
]);

function unescape(output: string) {
  return output.replaceAll(/\\(?:u([\da-f]{4})|(.))/gi, (_, code?: string, character?: string) => {
    if (code) return String.fromCharCode(Number.parseInt(code, 16));
    return controls.get(character ?? "") ?? character ?? "";
  });
}
