import { createHash } from "node:crypto";
import { keep, mask, text, type Scenario } from "./cases.ts";

// Reproduce the scanner comparison without storing token literals. These
// strings test offline pattern recognition only, never provider validation.
function suffix(id: string, length: number) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = createHash("sha512")
    .update("fictional-probe/" + id)
    .digest();
  return Array.from(bytes.subarray(0, length), (byte) =>
    alphabet.charAt(byte % alphabet.length),
  ).join("");
}

function probes(run: number, ending: string, variant: string): Scenario[] {
  const formats = [
    ["github", "ghp_", 36],
    ["gitlab", "glpat-", 20],
    ["npm", "npm_", 36],
    ["stripe", "sk_live_", 24],
    ["google", "AIza", 35],
    ["slack", "xoxb-123456789012-1234567890123-", 24],
    ["sendgrid", "SG." + suffix("sg-prefix" + run, 22) + ".", 43],
    ["huggingface", "hf_", 34],
  ] as const;
  return formats.flatMap(([provider, prefix, length]) => {
    const id = provider + "-" + run;
    const raw = suffix(provider + run, length);
    // Use the letter-only variant from the documented follow-up.
    const body =
      provider === "huggingface" ? raw.replace(/\d/g, (c) => "abcdefghij".charAt(Number(c))) : raw;
    const value = prefix + body;
    const control = "ref_" + body;
    const family = "provider-" + provider;
    return [
      {
        id: id + variant,
        family,
        level: "snippet",
        units: [
          text(
            "The service returned " + value + ending,
            keep("The service returned "),
            mask(value),
            keep(ending),
          ),
        ],
      },
      {
        id: id + variant + "-control",
        family,
        level: "snippet",
        units: [
          text(
            "The service returned " + control + ending,
            keep("The service returned " + control + ending),
          ),
        ],
      },
    ];
  });
}

const runs = [0, 1, 2, 3, 4];
export const providers = runs.flatMap((run) => probes(run, " today.", ""));
export const punctuation = runs.flatMap((run) => probes(run, ". Retry later.", "-period"));
