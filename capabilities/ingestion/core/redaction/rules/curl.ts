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
  for (const { groups, indices } of text.matchAll(parts)) {
    const found = Object.entries(requiredCapture(groups)).find(([, value]) => value);
    const [name, value] = requiredCapture(found);
    const [start] = requiredCapture(indices?.groups?.[name]);
    if (name === "curl") lines = 0;
    else if (name === "line") lines++;
    else if (lines < maxLines && !documentAt(start) && !isPlaceholder(name, value))
      yield* detections(text, start, value);
  }
}

function detections(text: string, start: number, value: string) {
  // A comma belongs to the sentence, and a backslash to the quote that closes the command.
  const end = start + value.replace(/(?<![\\,])[\\,]+$/, "").length;
  return withAndWithoutPunctuation(text, { kind: "credential", start, end });
}

function isPlaceholder(name: string, value: string) {
  if (name === "key") return false;
  const password = value
    .slice(value.indexOf(":") + 1)
    .replace(/^["']|(?<!["'.,\\])["'.,\\]+$/g, "");
  return (
    /^\d+:\d+$/.test(value) ||
    /^(?:|\$(?:|\w+|[{(].*)|<.*>|\[.*\]|\{\{.*\}\}|\*+|x+|pass(?:word)?|pwd|test|token|change(?:it|me)|\/\/.*)$/is.test(
      password,
    )
  );
}
