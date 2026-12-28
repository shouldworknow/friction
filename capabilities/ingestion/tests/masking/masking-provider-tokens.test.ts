import { hash } from "node:crypto";
import { describe, expect, test } from "vite-plus/test";
import { redactSession } from "../../operations/redaction/index.ts";
import { data, example, findNothing, mask, maskSession, text } from "../../testing/masking.ts";

// Deriving these from a hash keeps anything that looks like a real credential out of the repository.
const hex = hash("sha512", "friction synthetic token", "hex");
const alphanumeric = hash("sha512", "friction synthetic token", "base64").replace(/[^\w]/g, "");

const tokens = {
  npm: `npm_${alphanumeric.slice(0, 36)}`,
  DigitalOcean: `dop_v1_${hex.slice(0, 64)}`,
  "DigitalOcean OAuth": `doo_v1_${hex.slice(0, 64)}`,
  "DigitalOcean refresh": `dor_v1_${hex.slice(0, 64)}`,
  Heroku: `HRKU-${alphanumeric.slice(0, 60)}`,
  Artifactory: `AKCp${alphanumeric.slice(0, 69)}`,
  "Artifactory reference": `cmVmdGtu${alphanumeric.slice(0, 56)}`,
  "Slack app": `xapp-1-${alphanumeric.slice(0, 11)}-1234567890123-${hex.slice(0, 64)}`,
  "Slack configuration": `xoxe.xoxp-1-${alphanumeric.repeat(3).slice(0, 166)}`,
  Supabase: `sb_secret_${alphanumeric.slice(0, 22)}_${alphanumeric.slice(0, 8)}`,
};

describe.each(Object.entries(tokens))("a token from %s", (_, token) => {
  test.each([
    ["in prose", "Got [token], then retried."],
    ["in bold", "**[token]**"],
    ["in HTML", "<b>[token]</b>"],
    ["in a table", "|[token]|"],
    ["in a URL", "/[token]/pkg?x=[token]&y=1"],
    ["before a dash or a color code", "[token]—then [token]\u001b[0m"],
  ])("is masked %s", async (_place, template) => {
    expect(await mask(template.replaceAll("[token]", token))).toBe(
      template.replaceAll("[token]", "[REDACTED]"),
    );
  });
});

test("a token is masked in a value and in a name of JSON", async () => {
  expect(await maskSession(data({ note: `see ${tokens.npm}!`, [tokens.npm]: 1 }))).toEqual([
    '{"note":"see [REDACTED]!","[REDACTED]":1}',
  ]);
});

test("a token is a recognized credential, not a possible one", async () => {
  const { fields } = await redactSession([text(tokens.npm)], findNothing);

  expect(fields[0]?.redactions).toEqual([
    {
      at: "",
      start: 0,
      end: tokens.npm.length,
      category: "credential",
      reason: "Recognized provider credential",
    },
  ]);
});

test.each([
  "Set npm_config_registry, npm_lifecycle_event, dop_v1_ and HRKU-1234 (sb_secret_)",
  "Rename sb_secret_key_rotation_for_production_database to sb_secret_rotation",
])("text that only starts like a token stays visible: %s", async (message) => {
  expect(await mask(message)).toBe(message);
});

const cloudflare = alphanumeric.slice(0, 40);
const algolia = hex.slice(0, 32);

test.each([
  `CF_API_TOKEN = env.TOKEN || "«${cloudflare}»"`,
  `CLOUDFLARE_API_KEY: string = "«${cloudflare}»"`,
  `CF_TOKEN := "«${cloudflare}»"`,
  `'CLOUDFLARE_AUTH_KEY' => '«${cloudflare}»'`,
  `cloudflare_api_token: >-\n  «${cloudflare}»`,
  `algolia: "«${algolia}»"`,
  `ALGOLIA ?= «${algolia}»`,
  `algolia ::= «${algolia}»`,
  `new Algolia admin => '«${algolia}»'`,
])("a token without a prefix is recognized by its label: %s", async (marked) => {
  const { input, secret } = example(marked);

  expect(await mask(input)).not.toContain(secret);
});

test("an identifier or a hash with another label stays visible", async () => {
  const message = `CF_ACCOUNT_ID: ${algolia}, commit ${hex.slice(0, 40)}, Algolia index 7`;

  expect(await mask(message)).toBe(message);
});
