import { requiredCapture } from "../captures.ts";
import { containingDocument, type DocumentRange } from "../document-ranges.ts";
import type { Detection } from "../engine.ts";
import { withAndWithoutPunctuation } from "./values.ts";

const login = String.raw`(?:-[fgijklnoqrsvz]*u|--user)(?:=|[ \t]*)(?:${[
  String.raw`\\"(?<escaped>[^":\r\n]*:[^"\r\n]*?)\\"`,
  String.raw`"(?<double>[^":\r\n]*:(?:\\.|[^"\\\r\n])+)"`,
  String.raw`'(?<single>[^':\r\n]*:[^'\r\n]+)'`,
  String.raw`["']?(?<bare>(?:"[^"\r\n]*"|'[^'\r\n]*'|[^\s"'\x60;|&<>():])*:(?:"(?:\\.|[^"\\\r\n])+"|'[^'\r\n]+'|[^\s"'\x60;|&<>()]+))`,
].join("|")})`;
const header = String.raw`(?:-H|--header)(?:=|[ \t]*)(?:\\?["'])?(?:X-(?:[a-z]+-)?)?(?:Api-?)?(?:Key|Token):[ \t]*(?<key>[\w=~@.+/-]{8,})`;
const parts = new RegExp(
  String.raw`(?<curl>\bcurl\b)|(?<line>\r?\n)|(?<=\s)(?:${login}|${header})`,
  "dgi",
);

const maxLines = 10;

/**
 * Finds the login in `curl -u name:password` and the key in `curl -H "X-Key: …"`. The scanner
 * leaves out values that look like placeholders, such as "my-secret-pw", but people do use those.
 *
 * It doesn't follow the shell's syntax. What it couldn't read would hide the credentials after it.
 */
export function* curlCredentials(text: string, documents: DocumentRange[]): Generator<Detection> {
  const documentAt = containingDocument(documents);
  let lines = maxLines;
  let command: DocumentRange | undefined;
  for (const { groups, indices } of text.matchAll(parts)) {
    const found = Object.entries(requiredCapture(groups)).find(([, value]) => value);
    const [name, value] = requiredCapture(found);
    const [start] = requiredCapture(indices?.groups?.[name]);
    const document = documentAt(start);
    // A document that holds the whole command is inspected on its own.
    const isInspected = document !== undefined && document === command;
    if (name === "curl") [lines, command] = [0, document];
    else if (name === "line") lines++;
    else if (lines < maxLines && !isInspected && !isPlaceholder(name, value))
      yield* detections(text, start, value);
  }
}

function detections(text: string, start: number, value: string) {
  // A comma belongs to the sentence, and a backslash to the quote that closes the command.
  const end = start + value.replace(/(?<![\\,])[\\,]+$/, "").length;
  return withAndWithoutPunctuation(text, { kind: "credential", start, end });
}

function isPlaceholder(name: string, value: string) {
  // Words such as "undefined" or "YOUR_KEY" repeat too much to be a key. The scanner has this limit.
  if (name === "key") return entropy(value) <= 2.75;
  const password = value
    .slice(value.indexOf(":") + 1)
    .replace(/^["']|(?<!["'.,\\])["'.,\\]+$/g, "");
  return (
    // The user and group of another command, or the format of a date.
    /^(?:\d+:\d+$|\+%)/.test(value) ||
    /^(?:|\$(?:|\w+|[{(].*)|<.*>|\[.*\]|\{\{.*\}\}|\*+|x+|pass(?:word)?|pwd|test|token|change(?:it|me)|\/\/.*)$/s.test(
      password,
    )
  );
}

function entropy(value: string) {
  const counts = new Map<string, number>();
  for (const character of value) counts.set(character, (counts.get(character) ?? 0) + 1);
  const shares = [...counts.values()].map((count) => count / value.length);
  return -shares.reduce((sum, share) => sum + share * Math.log2(share), 0);
}
