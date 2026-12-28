import type { Detection } from "../engine.ts";

// The scanner recognizes these only before certain characters or near a related URL, so it
// misses them in Markdown, HTML and links. Their prefixes are distinctive enough on their own.
const formats = [
  /npm_[A-Za-z0-9]{36}/, // npm
  /do[opr]_v1_[a-f0-9]{64}/, // DigitalOcean
  /HRKU-[\w-]{60}/, // Heroku
  /(?<![A-Za-z0-9])AKCp[A-Za-z0-9]{68,70}/, // Artifactory
  /(?<![A-Za-z0-9])cmVmdGtu[A-Za-z0-9]{56}/, // Artifactory reference
  /sb_secret_[\w-]{22}_[\w-]{8}/, // Supabase
];
const token = new RegExp(formats.map(({ source }) => source).join("|"), "g");

export function* providerTokens(text: string): Generator<Detection> {
  for (const { index: start, 0: match } of text.matchAll(token))
    yield { kind: "provider", confidence: "high", start, end: start + match.length };
}
