import { assert, describe, expect, test } from "vite-plus/test";
import { redactSession } from "../operations/redaction/index.ts";

type Input = Parameters<typeof redactSession>[0][number];

async function maskAll(...inputs: Input[]) {
  const { records } = await redactSession(inputs, async () => []);
  return records.map(({ preview }) => preview);
}

async function mask(text: string) {
  const [preview] = await maskAll({ kind: "text", input: text });
  assert.isDefined(preview);
  return preview;
}

describe("credential fields in JSON", () => {
  const credentials = {
    credentials: [{ password: "private-password" }],
    headers: [{ key: "X-API-Key", value: "private-api" }],
    tokens: {
      apiToken: "private-api-token",
      jwt: "private-jwt",
      accessToken: "private-access",
      client_secret: "private-secret",
      privateKey: "private-key",
      GITHUB_TOKEN: "private-github",
    },
  };
  const json = JSON.stringify(credentials);
  const masked = json.replaceAll(/private-[a-z-]+/g, "[REDACTED]");

  test("are masked in structured data", async () => {
    expect(await maskAll({ kind: "data", input: json })).toEqual([masked]);
  });

  test("are masked in a document inside a message", async () => {
    expect(await mask(`Warning ${json} [search]`)).toBe(`Warning ${masked} [search]`);
  });

  test("don't include pagination, limits or ordinary headers", async () => {
    const input = JSON.stringify({
      headers: [{ name: "Accept", value: "application/json" }],
      next_page_token: "page2",
      max_tokens: 300,
      query: "token count",
      url: "https://example.test/users/1",
    });

    expect(await maskAll({ kind: "data", input })).toEqual([input]);
    expect(await mask(`Warning ${input} [search]`)).toBe(`Warning ${input} [search]`);
  });
});

test.for([
  {
    assignment: "an environment variable",
    input: "Basic authentication failed for AWS_SECRET_ACCESS_KEY=demo_aws",
    masked: "Basic authentication failed for AWS_SECRET_ACCESS_KEY=[REDACTED]",
  },
  {
    assignment: "a quoted export",
    input: "export OPENAI_API_KEY='demo key'",
    masked: "export OPENAI_API_KEY='[REDACTED]'",
  },
  {
    assignment: "several assignments on a line, one already masked",
    input: 'auth=demo_auth session_id=demo_session password=demo_password"[REDACTED]" 403',
    masked: 'auth=[REDACTED] session_id=[REDACTED] password=[REDACTED]"[REDACTED]" 403',
  },
])("$assignment loses only its credentials", async ({ input, masked }) => {
  expect(await mask(input)).toBe(masked);
});

describe("documents inside a message", () => {
  const alreadyMasked = '{"warning":"}","token":"[REDACTED]","id":9007199254740993}';

  test("keep existing masks, exact numbers and the results around them", async () => {
    const header = '{"message":"Authorization: Bearer alpha","amount":42}';
    const input = `Got ${alreadyMasked} then ${header}\nWarning {"nextPageToken":"continue"}`;

    expect(await mask(input)).toBe(input.replace("alpha", "[REDACTED]"));
  });

  test("are masked when they're encoded as a string", async () => {
    const encoded = JSON.stringify(alreadyMasked.replace("[REDACTED]", "private"));

    expect(await mask(encoded)).toBe(JSON.stringify(alreadyMasked));
  });

  const next = '\n{"nextPageToken":"continue"}';
  const documents = ['{"user":"abc","pass":"private"}', '[{"user":"abc"},{"pass":"private"}]'];
  const labels = ["credentials=", "credentials:\n"];

  test.for(labels.flatMap((label) => documents.map((document) => ({ label, document }))))(
    "are masked whole after $label, but not the next result ($document)",
    async ({ label, document }) => {
      expect(await mask(`${label}${document}${next}`)).toBe(`${label}[REDACTED]${next}`);
    },
  );

  test.for(documents)(
    "are masked inside a private key, but not the next result (%s)",
    async (document) => {
      const key = `-----BEGIN PRIVATE KEY-----\n${document}\n-----END PRIVATE KEY-----`;

      expect(await mask(`${key}${next}`)).toBe(`[REDACTED]${next}`);
    },
  );
});

describe("headers that wrap onto the next line", () => {
  test.for([
    ["Authorization: Bearer\n", "example-sentinel"],
    ["Authorization: Bearer\n", "example-sentinel="],
    ["Authorization:\nBearer ", "example-sentinel"],
    ["Authorization:\nBearer\n", "example-sentinel"],
    ["Proxy-Authorization: Basic\r\n  ", "Zm9vOmJhcg=="],
    ["Authorization:\nAuthorization: Bearer\n", "example-sentinel"],
  ])("lose only the value (%j, %j)", async ([label, value]) => {
    expect(await mask(`${label}${value}\nRetry after 30s`)).toBe(
      `${label}[REDACTED]\nRetry after 30s`,
    );
  });

  test("lose a value that looks like a label, but not the interval after it", async () => {
    const preview = await mask("Authorization: Bearer\nexample-sentinel-token=\nRetry after 30s");

    expect(preview).not.toContain("example-sentinel");
    expect(preview).toContain("after 30s");
  });

  const unfinished = [
    "Authorization:",
    "Authorization: Bearer",
    "Authorization:\nBearer",
    "Cookie:",
  ];
  const values = ["\nexample-sentinel", ' "a\nexample-sentinel"'];

  test.for(unfinished.flatMap((header) => values.map((value) => ({ header, value }))))(
    "can't hide the API key after them ($header, $value)",
    async ({ header, value }) => {
      const preview = await mask(`${header}\nX-API-Key:${value}\nRetry`);

      expect(preview).not.toContain("example-sentinel");
      expect(preview).toContain("Retry");
    },
  );
});

describe("cookies in a response", () => {
  test("are masked even when they're named like an attribute", async () => {
    expect(await mask("Set-Cookie: Path=/demo-session; Secure")).toBe(
      "Set-Cookie: [REDACTED]; Secure",
    );
  });

  test("with a value of three characters don't mask the same characters elsewhere", async () => {
    expect(await mask("Set-Cookie: beta=yes; Secure\nyes, retry")).toBe(
      "Set-Cookie: [REDACTED]; Secure\nyes, retry",
    );
  });
});

test("a credential after a word of four mebibytes still masks earlier copies", async () => {
  const word = "a".repeat(4 * 1024 * 1024);

  const previews = await maskAll(
    { kind: "text", input: "demo_secret" },
    { kind: "text", input: `${word} password=demo_secret` },
  );

  expect(previews).toEqual(["[REDACTED]", `${word} password=[REDACTED]`]);
});
