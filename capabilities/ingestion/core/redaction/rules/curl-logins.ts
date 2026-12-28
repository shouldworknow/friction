import type { Detection } from "../engine.ts";
import { matchAt } from "../spans.ts";
import { withAndWithoutPunctuation } from "./values.ts";

// A quote in the middle of a word closes what the whole command is quoted in.
const quoted = /(?<=[\s=:]|\s-\w+)(?:"(?:\\[^]|[^"\\])*"|'[^']*'|\\"[^"]*\\")/;
const word = new RegExp(
  `(?:${quoted.source}|${/\\[^\r\n]|\$\([^()]*\)|&(?![&\s])|[^\s"'`;|&()\\]/.source})+`,
  "y",
);
// The next line continues a command after a backslash or backtick, or if it starts with an option.
const gap = /(?:[ \t]|[\\`]\r?\n|\r?\n[ \t]+(?=-))+/y;

const anyQuoted = new RegExp(quoted, "g");

const option = /^(?:-[fgiIjkLlnNOqRsSvZ]*u|--user(?:=|$))/;

/**
 * Finds the login in `curl -u name:password`. The scanner leaves out passwords that look like
 * placeholders, such as "my-secret-pw", but people do use those.
 */
export function* curlLogins(text: string, remaining: string): Generator<Detection> {
  for (const { index } of text.matchAll(/\bcurl(?:\.exe)?(?=[ \t]|[\\`]?\r?\n)/g))
    yield* loginsAfter(remaining, index);
}

function* loginsAfter(text: string, command: number) {
  let followsOption = false;
  for (const { start, end } of words(text, command)) {
    const read = text.slice(start, end);
    const label: string | undefined = followsOption ? "" : option.exec(read)?.[0];
    if (label !== undefined) yield* login(text, start + label.length, end);
    followsOption = label === read;
    // The next search starts there, so that each part of the text is read only once.
    if (start > command && /\bcurl(?:\.exe)?$/.test(` ${read}`.replace(anyQuoted, " "))) return;
  }
}

function* words(text: string, from: number) {
  let start = from;
  let found = matchAt(word, text, start);
  while (found) {
    const end = start + found[0].length;
    yield { start, end };
    const space = matchAt(gap, text, end);
    if (!space) return;
    start = end + space[0].length;
    found = matchAt(word, text, start);
  }
}

function* login(text: string, from: number, to: number) {
  const parts = /^(\\?["']|)([^:]*:(.+?))\1,?$/s.exec(text.slice(from, to));
  const [, quote = "", value = "", password = ""] = parts ?? [];
  if (isPlaceholder(password)) return;
  const start = from + quote.length;
  yield* withAndWithoutPunctuation(text, { kind: "credential", start, end: start + value.length });
}

function isPlaceholder(password: string) {
  const bare = password.replace(/^["']|["'.]+$/g, "");
  return /^(?:|\$(?:\w+|[{(].*)|<.*>|\[.*\]|\{\{.*\}\}|\*+|x+|pass(?:word)?|pwd|test|token|change(?:it|me)|\/\/.*)$/is.test(
    bare,
  );
}
