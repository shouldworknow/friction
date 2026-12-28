import { createHash } from "node:crypto";
import { keep, mask, text, type Scenario, type Unit } from "./cases.ts";

type Format = {
  provider: string;
  prefix: string;
  length: number;
  lettersOnly?: boolean;
  // Known leak. The scanner misses these in Markdown, HTML and links.
  visibleInMarkup?: true;
};

const formats: Format[] = [
  { provider: "github", prefix: "ghp_", length: 36 },
  { provider: "gitlab", prefix: "glpat-", length: 20 },
  { provider: "npm", prefix: "npm_", length: 36 },
  { provider: "stripe", prefix: "sk_live_", length: 24, visibleInMarkup: true },
  { provider: "google", prefix: "AIza", length: 35, visibleInMarkup: true },
  { provider: "slack", prefix: "xoxb-123456789012-1234567890123-", length: 24 },
  { provider: "sendgrid", prefix: "SG.", length: 43, visibleInMarkup: true },
  { provider: "huggingface", prefix: "hf_", length: 34, lettersOnly: true, visibleInMarkup: true },
];

type Sentence = { opening: string; ending: string; variant: string };
const returned = "The service returned ";
const maskedInMarkup = formats.filter(({ visibleInMarkup }) => !visibleInMarkup);

export const providers = probes(formats, { opening: returned, ending: " today.", variant: "" });
export const punctuation = probes(formats, {
  opening: returned,
  ending: ". Retry later.",
  variant: "-period",
});
export const markup = [
  ...probes(maskedInMarkup, { opening: `${returned}**`, ending: "** today.", variant: "-bold" }),
  ...probes(maskedInMarkup, { opening: `${returned}<b>`, ending: "</b> today.", variant: "-html" }),
  ...probes(maskedInMarkup, { opening: "GET /", ending: "/status?v=2", variant: "-link" }),
];

function probes(from: Format[], sentence: Sentence) {
  const runs = [0, 1, 2, 3, 4];
  return runs.flatMap((run) => from.flatMap((format) => probe(run, format, sentence)));
}

/** Pairs a made-up credential with a reference that shares its characters but not its prefix. */
function probe(run: number, format: Format, { opening, ending, variant }: Sentence) {
  const { provider } = format;
  const id = `${provider}-${run}${variant}`;
  const family = `provider-${provider}`;
  const characters = fictionalCharacters(run, format);
  const credential = `${prefixOf(run, format)}${characters}`;
  const reference = `${opening}ref_${characters}${ending}`;
  return [
    snippet(
      id,
      family,
      text(`${opening}${credential}${ending}`, keep(opening), mask(credential), keep(ending)),
    ),
    snippet(`${id}-control`, family, text(reference, keep(reference))),
  ];
}

function snippet(id: string, family: string, unit: Unit): Scenario {
  return { id, family, level: "snippet", units: [unit] };
}

// SendGrid's credentials have two random parts.
function prefixOf(run: number, { provider, prefix }: Format) {
  return provider === "sendgrid" ? `${prefix}${hashCharacters(`sg-prefix${run}`, 22)}.` : prefix;
}

function fictionalCharacters(run: number, { provider, length, lettersOnly }: Format) {
  const characters = hashCharacters(`${provider}${run}`, length);
  if (!lettersOnly) return characters;
  return characters.replace(/\d/g, (digit) => "abcdefghij".charAt(Number(digit)));
}

// Deriving these from a hash keeps anything that looks like a real credential out of the repository.
function hashCharacters(id: string, length: number) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = createHash("sha512").update(`fictional-probe/${id}`).digest();
  return Array.from(bytes.subarray(0, length), (byte) =>
    alphabet.charAt(byte % alphabet.length),
  ).join("");
}
