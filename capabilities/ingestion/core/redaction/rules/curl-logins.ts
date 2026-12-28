import { requiredCapture } from "../captures.ts";
import type { Detection } from "../engine.ts";

const nearby = 1000;

/**
 * Finds the login in `curl -u name:password`. The scanner leaves out passwords that look like
 * placeholders, such as "my-secret-pw", but people do use those.
 */
export function* curlLogins(text: string): Generator<Detection> {
  const logins =
    /(?<=\s)(?:-u|--user(?=[=\s"']))(?:=|[ \t]*)(?:"(?<double>[^":\r\n]+:[^"\r\n]+)"|'(?<single>[^':\r\n]+:[^'\r\n]+)'|(?<bare>[^\s"'`:;|&<>()]+:[^\s"'`;|&<>()]+))/dg;
  for (const { index, groups, indices } of text.matchAll(logins)) {
    const name = ["double", "single", "bare"].find((group) => groups?.[group] !== undefined);
    const [start, end] = requiredCapture(indices?.groups?.[requiredCapture(name)]);
    const login = text.slice(start, end);
    if (isPlaceholder(login.slice(login.indexOf(":") + 1)) || !isCurl(text, index)) continue;
    yield { kind: "credential", start, end };
  }
}

function isPlaceholder(password: string) {
  return /^(?:\$[\w{(].*|<.*>|\[.*\]|\{\{.*\}\}|\*+|x+|pass(?:word)?|pwd|test|token|change(?:it|me))$/i.test(
    password,
  );
}

// A command ends at a line break, unless a backslash continues it on the next line.
function isCurl(text: string, option: number) {
  const before = text.slice(Math.max(0, option - nearby), option);
  const command = before.split(/[;|]|(?<!\\)\r?\n/).at(-1) ?? "";
  return /\bcurl\b/.test(command);
}
