import { captures } from "../spans.ts";

export function* emails(text: string) {
  const loginEnds = new Set(
    Array.from(text.matchAll(/:\/\/[^/\s@]+@/g), (login) => login.index + login[0].length - 1),
  );
  const address = /(?<![\w.+%-])([\w.+%-]+@[\w.-]+\.[a-z]{2,})/dgi;
  for (const span of captures(text, address, "email"))
    if (!loginEnds.has(text.indexOf("@", span.start))) yield span;
}

export function homeDirectories(text: string) {
  return captures(
    text,
    /((?:\/(?:Users|home)\/|[A-Za-z]:[\\/]Users[\\/]|~\/)[^\s"'<>]+)/dg,
    "home",
  );
}
