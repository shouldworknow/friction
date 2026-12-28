import type { Detection } from "../engine.ts";
import { captures } from "../spans.ts";

// The scanner recognizes these only before certain characters or near a related URL, so it
// misses them in Markdown, HTML and links. Their prefixes are distinctive enough on their own.
const formats = [
  /npm_[A-Za-z0-9]{36}/, // npm
  /do[opr]_v1_[a-f0-9]{64}/, // DigitalOcean
  /HRKU-[\w-]{60}/, // Heroku
  /xapp-\d{1,10}-[A-Za-z0-9]{11}-\d{13}-[a-fA-F0-9]{64}/, // Slack app
  /xoxe\.xoxp-\d{1,10}-[A-Za-z0-9]{166}/, // Slack configuration
  /(?<![A-Za-z0-9])AKCp[A-Za-z0-9]{68,70}/, // Artifactory
  /(?<![A-Za-z0-9])cmVmdGtu[A-Za-z0-9]{56}/, // Artifactory reference
  /sb_secret_[\w-]{22}_[\w-]{8}/, // Supabase
];
const prefixed = new RegExp(`(${formats.map(({ source }) => source).join("|")})`, "dg");

// These have no prefix. Code can put a type, a default or a line break between label and token.
const labelled = [
  /\b(?:CLOUDFLARE|CF)_(?:API_TOKEN|API_KEY|TOKEN|AUTH_KEY)\b["']?\s*[=:].{0,20}?\b([\w-]{40})\b/dgis,
  /algolia[ \t\w.-]{0,20}[\s'"?]{0,3}[=:>|,][=:>|\s"'`]{0,7}([a-z0-9]{32})(?![\w-])/dgi,
];

export function* providerTokens(text: string): Generator<Detection> {
  for (const pattern of [prefixed, ...labelled])
    for (const { start, end } of captures(text, pattern, "credential"))
      yield { kind: "provider", confidence: "high", start, end };
}
