import { requiredCapture } from "../captures.ts";
import { containingDocument, type DocumentRange } from "../document-ranges.ts";
import type { Detection } from "../engine.ts";
import { shift } from "../spans.ts";
import { withAndWithoutPunctuation } from "./values.ts";

// The option and its value can have quotes of their own, as in ["curl", "-u", "name:password"], or
// be items of a YAML list.
const separator = String.raw`(?:["'](?:,\s*|[ \t]+)|["']?\r?\n[ \t]*-[ \t]+|=|[ \t]*)`;

// A name has a limited length, so that a long list without a login isn't read again and again.
const loginOption = "(?:-[fgijklnoqrsvz]*u|--user)";
const login = String.raw`${loginOption}${separator}(?!\s)(?:${[
  String.raw`\\"(?<escaped>[^":\r\n]*:[^"\r\n]*?)\\"`,
  String.raw`[bfru]{0,2}"(?<double>[^":\r\n]*:(?:\\.|[^"\\\r\n])+)"`,
  String.raw`[bfru]{0,2}'(?<single>[^':\r\n]*:[^'\r\n]+)'`,
  // Not a variable in a list, nor what follows the quote that closes the option.
  String.raw`(?<!,\s*)(?!["'][\s,)\]])["']?(?<bare>(?:"[^"\r\n]*"|'[^'\r\n]*'|[^\s"'\x60;|&<>():]){0,500}:(?:"(?:\\.|[^"\\\r\n])+"|'[^'\r\n]+'|[^\s"'\x60;|&<>()]+))`,
].join("|")})`;
const headerKey = String.raw`(?:X-(?:[a-z]+-)?)?(?:Api-?)?(?:Key|Token):[ \t]*(?<key>[\w=~@.+/-]{8,})`;
const header = String.raw`(?:-H|--header)${separator}(?:\\?["'])?${headerKey}`;
const parts = new RegExp(
  String.raw`(?<curl>\bcurl\b)|(?<line>\r?\n)|(?<=[\s"'])(?:${login}|${header})`,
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

const itemParts = new RegExp(
  `^(?:${[
    String.raw`(?:${loginOption}\n|[^\n]*\n(?:-[fgijklnoqrsvz]*u|--user=))(?<login>[^:\n]*:.+)$`,
    String.raw`(?:(?:-H|--header)\n|[^\n]*\n(?:-H|--header=))${headerKey}`,
  ].join("|")})`,
  "dis",
);

export function isCurl(value: unknown) {
  return typeof value === "string" && /(?:^|[\\/])curl(?:\.exe)?$/.test(value);
}

/**
 * Finds the same in each item of a parsed list, such as `["curl", "-u", "name:password"]`. The
 * command can also be beside its arguments, as in `{"command": "curl", "args": ["-u", …]}`.
 */
export function curlItems(items: readonly unknown[], areArguments = false): Detection[][] {
  let followsCurl = areArguments;
  let option = "";
  return items.map((item) => {
    const text = typeof item === "string" ? item : "";
    const found = followsCurl ? itemDetections(option, text) : [];
    followsCurl ||= isCurl(item);
    option = /^--?[a-z]+$/i.test(text) ? text : "";
    return found;
  });
}

function itemDetections(option: string, item: string): Detection[] {
  const { groups = {}, indices } = itemParts.exec(`${option}\n${item}`) ?? {};
  return Object.entries(groups).flatMap(([name, value]: [string, string?]) => {
    if (value === undefined || isPlaceholder(name, value)) return [];
    const [start, end] = requiredCapture(indices?.groups?.[name]);
    return shift([{ kind: "credential", start, end }], -(option.length + 1));
  });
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
