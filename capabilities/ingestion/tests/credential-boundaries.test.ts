import { assert, expect, test } from "vite-plus/test";
import { redactSession } from "../operations/redaction/index.ts";

const noProviders = async () => [];
async function mask(input: string) {
  const { records } = await redactSession([{ kind: "text", input }], noProviders);
  const [record] = records;
  assert.isDefined(record);
  return record.preview;
}

test("masks credential fields in structured and embedded JSON while preserving pagination and diagnostics", async () => {
  const data = {
    credentials: [{ password: "private-password" }],
    headers: [
      { key: "X-API-Key", value: "private-api" },
      { name: "Accept", value: "application/json" },
    ],
    tokens: {
      apiToken: "private-api-token",
      jwt: "private-jwt",
      accessToken: "private-access",
      client_secret: "private-secret",
      privateKey: "private-key",
      GITHUB_TOKEN: "private-github",
    },
    next_page_token: "page2",
    max_tokens: 300,
    query: "token count",
    url: "https://example.test/users/1",
  };
  const input = JSON.stringify(data);
  const masked = input.replaceAll(/private-[a-z-]+/g, "[REDACTED]");
  const { records } = await redactSession([{ kind: "data", input }], noProviders);
  expect(records[0]?.preview).toBe(masked);
  expect(await mask("Warning " + input + " [search]")).toBe("Warning " + masked + " [search]");
});

test("environment variables and inline assignments retain surrounding diagnostics", async () => {
  const input = [
    "Basic authentication failed for AWS_SECRET_ACCESS_KEY=demo_aws",
    "export OPENAI_API_KEY='demo key'",
    'auth=demo_auth session_id=demo_session password=demo_password"[REDACTED]" 403',
  ].join("\n");
  expect(await mask(input)).toBe(
    [
      "Basic authentication failed for AWS_SECRET_ACCESS_KEY=[REDACTED]",
      "export OPENAI_API_KEY='[REDACTED]'",
      'auth=[REDACTED] session_id=[REDACTED] password=[REDACTED]"[REDACTED]" 403',
    ].join("\n"),
  );
});

test("embedded documents retain existing masks, precise IDs and adjacent results", async () => {
  const block = '{"warning":"}","token":"[REDACTED]","id":9007199254740993}';
  const next = '{"nextPageToken":"continue"}';
  const first = '{"message":"Authorization: Bearer alpha","amount":42}';
  const input = "Got " + block + " then " + first + "\nWarning " + next;
  expect(await mask(input)).toBe(input.replace("alpha", "[REDACTED]"));
  expect(await mask(JSON.stringify(block.replace("[REDACTED]", "private")))).toBe(
    JSON.stringify(block),
  );
});

test.each(['{"user":"abc","pass":"private"}', '[{"user":"abc"},{"pass":"private"}]'])(
  "masks assigned credential documents without consuming the next result (%#)",
  async (doc) => {
    const next = '\n{"nextPageToken":"continue"}';
    for (const label of ["credentials=", "credentials:\n"]) {
      expect(await mask(label + doc + next)).toBe(label + "[REDACTED]" + next);
    }
    expect(
      await mask("-----BEGIN PRIVATE KEY-----\n" + doc + "\n-----END PRIVATE KEY-----" + next),
    ).toBe("[REDACTED]" + next);
  },
);

test.each([
  "Authorization: Bearer\nexample-sentinel",
  "Authorization: Bearer\nexample-sentinel=",
  "Authorization:\nBearer example-sentinel",
  "Authorization:\nBearer\nexample-sentinel",
  "Proxy-Authorization: Basic\r\n  Zm9vOmJhcg==",
  "Authorization:\nAuthorization: Bearer\nexample-sentinel",
])("masks wrapped authorization values and keeps the next diagnostic (%#)", async (header) => {
  const input = header + "\nRetry after 30s";
  expect(await mask(input)).toBe(input.replace(/example-sentinel=?|Zm9vOmJhcg==/, "[REDACTED]"));
});

test("a wrapped value ending in token= stays private without losing the retry interval", async () => {
  const result = await mask("Authorization: Bearer\nexample-sentinel-token=\nRetry after 30s");
  expect(result).not.toContain("example-sentinel");
  expect(result).toContain("after 30s");
});

test.each(["Authorization:", "Authorization: Bearer", "Authorization:\nBearer", "Cookie:"])(
  "an unfinished header cannot hide the next API key (%#)",
  async (header) => {
    for (const value of ["\nexample-sentinel", ' "a\nexample-sentinel"']) {
      const result = await mask(header + "\nX-API-Key:" + value + "\nRetry");
      expect(result).not.toContain("example-sentinel");
      expect(result).toContain("Retry");
    }
  },
);

test("a credential after an uninterrupted four MiB word still protects earlier copies", async () => {
  const word = "a".repeat(4 * 1024 * 1024);
  const { records } = await redactSession(
    [
      { kind: "text", input: "demo_secret" },
      { kind: "text", input: word + " password=demo_secret" },
    ],
    noProviders,
  );
  expect(records[0]?.preview).toBe("[REDACTED]");
  expect(records[1]?.preview).toBe(word + " password=[REDACTED]");
});
