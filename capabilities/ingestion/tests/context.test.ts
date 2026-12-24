import { hash } from "node:crypto";
import { scanSessions } from "../testing/redaction-benchmark/scan.ts";
import { assert, expect, test } from "vite-plus/test";
import { resultBlocks } from "../operations/redaction/blocks.ts";
import { detectContext, detectBlocks } from "../operations/redaction/context.ts";
import { redactSpans } from "../core/redaction/engine.ts";

async function inspect(text: string, label?: string) {
  return redactSpans(text, await detectContext(text, label));
}

async function previews(blocks: string[]) {
  const spans = await detectBlocks(blocks);
  return blocks.map((text, i) => {
    const matches = spans[i];
    assert.isDefined(matches);
    return redactSpans(text, matches).preview;
  });
}

test("masks a folded authorization value and preserves the next diagnostic", async () => {
  const input = "🌊 Proxy-Authorization: Bearer HEAD\r\n\tTAIL=\r\n  Warning: quota exceeded";
  const result = await inspect(input);
  expect(result.preview).toBe(
    "🌊 Proxy-Authorization: Bearer [REDACTED]\r\n\t[REDACTED]\r\n  Warning: quota exceeded",
  );
  expect(result.redactions.map(({ start, end }) => input.slice(start, end))).toEqual([
    "HEAD",
    "TAIL=",
  ]);
});

test("projects continuations onto their original MCP blocks only", async () => {
  const blocks = [
    "Payment plan Basic",
    "Warning: quota exceeded",
    "Authorization: Bearer",
    "first_part\n",
    "  second_part",
    "Retry",
    "Trouble\n-----BEGIN OPENSSH PRIVATE KEY-----",
    "key material",
    "-----END OPENSSH PRIVATE KEY-----\nDone",
  ];
  expect(await previews(blocks)).toEqual([
    "Payment plan Basic",
    "Warning: quota exceeded",
    "Authorization: Bearer",
    "[REDACTED]\n",
    "  [REDACTED]",
    "Retry",
    "Trouble\n[REDACTED]",
    "[REDACTED]",
    "[REDACTED]\nDone",
  ]);
});

test("uses field names and assignments, keeping references and diagnostics legible", async () => {
  expect((await inspect("No Cookie:")).preview).toBe("No Cookie:");
  expect((await inspect("example", "X-API-Key")).preview).toBe("[REDACTED]");
  const possible = await inspect("reference 123", "authentication");
  expect(possible.preview).toBe("[REDACTED]");
  expect(possible.redactions).toMatchObject([
    { possible: true, reason: "Possible credential in context" },
  ]);
  const input =
    'Contact a+b@example.invalid about /Users/alex/app. Password="one two" API_KEY=other&nextPageToken=abc';
  expect((await inspect(input)).preview).toBe(
    'Contact [REDACTED] about [REDACTED] Password="[REDACTED]" API_KEY=[REDACTED]&nextPageToken=abc',
  );
  expect(
    (await inspect("nextPageToken=abc\nBasic plan\nWarning: password expired")).redactions,
  ).toEqual([]);
  expect((await inspect("abc", "continuationToken")).redactions).toEqual([]);
});

function encode(value: string) {
  return "Request: " + JSON.stringify(JSON.stringify(value)) + " (retry)";
}

test("masks the original range inside multiply encoded JSON without rewriting other bytes", async () => {
  const doc = String.raw`{"note":"☕ \"ok\"", "pass\u0077ord":"a\"b\\c", "id":9007199254740993, "pageToken":"continue"}`;
  const result = await inspect(encode(doc));
  expect(result.preview).toBe(encode(doc.replace(String.raw`a\"b\\c`, "[REDACTED]")));
});

test("interprets named headers regardless of key order and falls back on malformed JSON", async () => {
  const headers =
    '[{"value":"sample","name":"X-API-Key"},{"key":"Accept","value":"application/json"}]';
  expect((await inspect(headers)).preview).toBe(headers.replace("sample", "[REDACTED]"));
  expect((await inspect('body {"password":"example"')).preview).toBe(
    'body {"password":"[REDACTED]"',
  );
});

test("combines field context with scanner detections and returns safe redaction locations", async () => {
  const request = {
    headers: [{ name: "X-API-Key", value: "sample" }],
    authentication: "demo_ref",
    pageToken: "page1",
  };
  const result = {
    content: [
      { type: "text", text: "Authorization: Basic" },
      { type: "text", text: "secret123" },
    ],
    structuredContent: { password: "other" },
  };
  const { results } = await scanSessions([
    [
      { kind: "data", input: JSON.stringify(request) },
      { kind: "result", input: JSON.stringify(result) },
    ],
  ]);
  const [session] = results;
  assert.isDefined(session);
  const [action, feedback] = session;
  expect(action?.output).toBe(
    JSON.stringify(request).replace("sample", "[REDACTED]").replace("demo_ref", "[REDACTED]"),
  );
  expect(action?.detection.possible).toEqual([
    { at: "/authentication", start: 0, end: 8, reason: "Possible credential in context" },
  ]);
  expect(JSON.stringify(action?.detection)).not.toContain("demo_ref");
  expect(feedback?.output).toBe(
    JSON.stringify(result).replace("secret123", "[REDACTED]").replace("other", "[REDACTED]"),
  );
}, 90000);

test("masks complete credentials in quoted headers, cookies, URLs and authorization prose", async () => {
  const snippets = [
    'Authorization: "Bearer example token"',
    '{"authorization":"Bearer example"',
    "Cookie: session=example; other=example",
    "postgres://demo:example@db.invalid/main",
    "Use Bearer example or Basic cHJpdmF0ZQ==",
    "Authorization: Digest username=demo, response=example",
    "https://host.invalid?access_token=example&limit=2",
  ];
  const output = (await inspect(snippets.join("\n"))).preview;
  expect(output).not.toMatch(/example|cHJpdmF0ZQ/);
  expect(output).toContain("@db.invalid/main");
  expect(output).toContain("&limit=2");
  expect((await inspect("Payment plan Basic\nWarning: quota exceeded")).redactions).toEqual([]);
});

test("preserves credential context at document and container boundaries", async () => {
  const cases = [
    'password="[fictional]"',
    'password=["fictional"]',
    'payload: {"password":["fictional"]}',
    '{"name":"X-API-Key","value":["fictional"]}',
    '{"credentials":[{"value":"fictional"}]}',
    "Authorization: Bearer first   \r\n\tfictional==\r\nStatus: retrying",
    '-----BEGIN PRIVATE KEY-----\n["fictional"]\n-----END PRIVATE KEY-----',
  ];
  for (const input of cases) expect((await inspect(input)).preview).not.toContain("fictional");
  expect(
    (await inspect('body {"credentials":[{"value":"fictional"}],"status":"retry"}')).preview,
  ).toBe('body {"credentials":[{"value":"[REDACTED]"}],"status":"retry"}');
});

test("scans decoded provider values and isolates malformed blocks", async () => {
  const value = "npm_" + hash("sha256", "fictional package").slice(0, 36);
  const input = JSON.stringify({ pageToken: value }).replace("_", "\\u005f");
  const cookie = JSON.stringify({
    "Set-Cookie": "sid=fictional; Path=/" + value + "; Secure",
  }).replace("_", "\\u005f");
  const blocks = ["Notice: [1,", '{"value":"example","name":"X-API-Key"}'];
  const result = JSON.stringify({
    content: blocks.map((text) => ({ type: "text", text })),
    structuredContent: { credentials: [{ value: "private" }], password: 123456 },
  });
  const { results } = await scanSessions([
    [
      { kind: "text", input },
      { kind: "result", input: result },
    ],
    [{ kind: "text", input: cookie }],
  ]);
  expect(results[1]?.[0]?.output).toBe('{"Set-Cookie":"[REDACTED]; Path=/[REDACTED]; Secure"}');
  expect(results[0]?.[0]?.output).toBe('{"pageToken":"[REDACTED]"}');
  const feedback = results[0]?.[1];
  assert.isDefined(feedback);
  expect(feedback.output).not.toMatch(/example|private|123456/);
}, 90000);

test("preserves ordinary plan names and distinguishes email links from URL login details", async () => {
  const input =
    "Payment plan Basic included\nmailto:alex@example.invalid\nCookie:\n  session=first; refresh=second";
  const output = (await inspect(input)).preview;
  expect(output).toContain("Payment plan Basic included");
  expect(output).not.toMatch(/alex|first|second/);
});

test("omits an embedded document when an unquoted numeric credential cannot take a text mask", async () => {
  const text = 'Error: {"password":123456} after retry';
  const field = await inspect(text);
  expect(field.preview).toBe("Error: [OMITTED] after retry");
  expect(field.redactions[0]?.category).toBe("omission");
});

test("keeps a private key inside JSON from swallowing the closing quote or diagnostic", async () => {
  const doc = JSON.stringify({ error: "-----BEGIN PRIVATE KEY-----\nexample", status: "retry" });
  expect((await inspect(doc)).preview).toBe('{"error":"[REDACTED]","status":"retry"}');
});

test("recognizes a named header split over adjacent JSON text blocks", async () => {
  const blocks = ['{"name":"Authorization",', '"value":"secret"}', "Warning: quota exceeded"];
  expect(await previews(blocks)).toEqual([
    '{"name":"Authorization",',
    '"value":"[REDACTED]"}',
    "Warning: quota exceeded",
  ]);
});

test("recognizes unpadded Basic credentials, folded cookies and trailing diagnostics", async () => {
  const text =
    "Use Basic dXNlcjpwYXNz\nCookie: session=abc;\n  refresh=def\nAuthorization: Bearer abc\n  def== (response 401)";
  const result = await inspect(text);
  expect(result.preview).not.toMatch(/dXNlcjpwYXNz|abc|def/);
  expect(result.preview).toContain("(response 401)");
});

test("limits incomplete inspection to the embedded document and resumes at the next field", async () => {
  const nested = "[".repeat(20000) + "0" + "]".repeat(20000);
  const field = await inspect("body " + nested + ' retry {"value":"public"}');
  expect(field.preview).toBe('body [OMITTED] retry {"value":"public"}');
  expect(field.redactions[0]?.category).toBe("omission");
});

test("associates split credentials with the right block across non-text content", async () => {
  const before = { type: "text", text: "same" };
  const after = { ...before };
  const content = [
    before,
    { type: "Text", text: "Authorization: Bearer" },
    null,
    { type: "image" },
    { text: "ignored" },
    { type: "resource", text: "ignored" },
    after,
  ];
  const blocks = resultBlocks({ content });
  expect(blocks.map(({ block }) => block)).toEqual([before, content[1], after]);
  const masked = await previews(blocks.map(({ text }) => text));
  expect(masked[0]).toBe("same");
  expect(masked[2]).toBe("[REDACTED]");
  expect(resultBlocks({ structuredContent: {} })).toEqual([]);
});

const failingScan = () => Promise.reject(new Error("Credential scan failed"));

test("propagates scanner failure from nested inspection without releasing unchecked text", async () => {
  await expect(detectContext('{"value":"sample"}', "", failingScan)).rejects.toThrow(
    "Credential scan failed",
  );
});

test("masks signed URL parameters in place and preserves public signature references", async () => {
  const input =
    "📦 https://store.example.test/build.zip?sp=r&sig=demo%2Btest%2Fvalue%3D&se=2031-07-14T11:35:00Z#trace";
  const expected =
    "📦 https://store.example.test/build.zip?sp=r&sig=[REDACTED]&se=2031-07-14T11:35:00Z#trace";
  const result = await inspect(input);
  expect(result.preview).toBe(expected);
  const control =
    "signature=public GET /build.zip.sig?signatureVersion=4&design=blue#signature=ok /a?sig=[REDACTED]";
  expect((await inspect(control)).preview).toBe(control);
  expect((await inspect("public", "signature")).preview).toBe("public");
});

test("finds repeated signatures in prose, keeping punctuation and unrelated parameters", async () => {
  const input =
    "(GET /a?SIG=demo+1==&amp;Signature=demo/2#trace), /b?X-Goog-Signature=demo_3. Retry /c?s%69g=demo_4&v=9";
  expect((await inspect(input)).preview).toBe(
    "(GET /a?SIG=[REDACTED]&amp;Signature=[REDACTED]#trace), /b?X-Goog-Signature=[REDACTED]. Retry /c?s%69g=[REDACTED]&v=9",
  );
  expect((await inspect("/a?bad%=ok&sig=bad%zz&se=2")).preview).toBe(
    "/a?bad%=ok&sig=[REDACTED]&se=2",
  );
});

test("empty or already masked signatures leave nearby diagnostics unchanged", async () => {
  const blocks = [
    'curl "/a?sig=[REDACTED]"',
    "/b?sig=",
    "Warning: quota exceeded",
    "/c?sig=",
    "HTTP 403 expired",
  ];
  expect(await previews(blocks)).toEqual(blocks);
});

test("preserves Set-Cookie attributes and the redirect while keeping request cookies private", async () => {
  const attrs = "Path=/admin; Secure; HttpOnly; SameSite=Lax";
  const input =
    "HTTP/1.1 302 Found\r\nSet-Cookie: sessionid=demo_secret; " +
    attrs +
    "\r\nLocation: /dashboard";
  const result = await inspect(input);
  expect(result.preview).toBe(input.replace("sessionid=demo_secret", "[REDACTED]"));
  const request = await inspect("Cookie: sessionid=demo_secret; Path=/private; Secure=another");
  expect(request.preview).toBe("Cookie: [REDACTED]");
});

test("malformed cookie payloads and unrecognized attributes cannot expose hidden values", async () => {
  const broken = 'sid="start; Path=/private; tail"; Secure';
  expect((await inspect("Set-Cookie: " + broken)).preview).toBe("Set-Cookie: [REDACTED]");
  expect((await inspect(broken, "Set-Cookie")).preview).toBe("[REDACTED]");
  expect((await inspect("opaque; Path=/private", "Set-Cookie")).preview).toBe("[REDACTED]");
  const input = "Set-Cookie: id=abc; Path=/admin; Secure=another; extension=private; HttpOnly";
  expect((await inspect(input)).preview).toBe(
    "Set-Cookie: [REDACTED]; Path=/admin; [REDACTED]; [REDACTED]; HttpOnly",
  );
  const expired = "sEt-CoOkIe: sid=; pAtH=/; mAx-AgE=0; Secure; HttpOnly";
  expect((await inspect(expired)).preview).toBe(expired.replace("sid=", "[REDACTED]"));
});

test("invitation cues leave ordinary mentions and public identifiers alone", async () => {
  const control = [
    "The join code differs from the public team ID WXYZ-7964.",
    "Join code: invalid. Invitation code is expired.",
    "The invite code field is required. The invitation code wasn't provided.",
    "Invite code HTTP 403. No code returned.",
    "Is the join code read-only? See the invitation code input-field.",
    "The join code MUST be provided. An invitation code is REQUIRED.",
    "Directory ID: PINE-83LQ-5JZA. Code: 778899.",
    "The join code is [REDACTED].",
  ].join("\n");
  expect((await inspect(control)).preview).toBe(control);
});

test("quoted and assigned invitation codes keep their delimiters and offsets", async () => {
  const input =
    '🌺 Invite code: "orchid". Invitation code is `SAND-4YK8`. join_code=449812&team=PUBLIC-4265';
  const result = await inspect(input);
  expect(result.preview).toBe(
    '🌺 Invite code: "[REDACTED]". Invitation code is `[REDACTED]`. join_code=[REDACTED]&team=PUBLIC-4265',
  );
  expect(result.redactions.map(({ start, end }) => input.slice(start, end))).toEqual([
    "orchid",
    "SAND-4YK8",
    "449812",
  ]);
});

test("one-time codes need a direct link between the value and the sign-in cue", async () => {
  for (const [message, code] of [
    ["Your one-time password (OTP) is 483597.", "483597"],
    ["Your 2FA code is **957403**.", "957403"],
    ["MFA code: 378571", "378571"],
    ["Your authentication code is 957402.", "957402"],
    ["OTP: 049572. Error code: 530128.", "049572"],
    ["Your one-time code is ‘4836’.", "4836"],
    ["538241 is your verification code. Expires in 90s.", "538241"],
    ["Your one time password: 53194627", "53194627"],
    ["Sign-in code 704592, never share it.", "704592"],
    ["Use 118329 as your one-time passcode.", "118329"],
    ["Your OTP is: 558749.", "558749"],
  ] as const) {
    const field = await inspect(message);
    expect(field.preview).toBe(message.replace(code, "[REDACTED]"));
  }

  const diagnostics =
    "OTP expired. Error code: 218417. The passcode is valid for 1200 seconds. " +
    "Request 321375 timed out. OTP: disabled. Build code 470104. Code: 049572.";
  expect((await inspect(diagnostics)).preview).toBe(diagnostics);
});

test("the benchmark counts one location whether a mask has one reason or two", async () => {
  const { results } = await scanSessions(
    ["foo", "food"].map((value) => [
      { kind: "data" as const, input: JSON.stringify({ authentication: value }) },
      { kind: "text" as const, input: "join code: ABC" + value + "1" },
    ]),
  );
  const invitations = results.map((batch) => batch[1]);
  for (const invitation of invitations) {
    assert.isDefined(invitation);
    expect(invitation.output).toBe("join code: [REDACTED]");
    expect(invitation.detection.possible).toHaveLength(1);
  }
  // Only the four-character copy also matches inside the invitation code.
  expect(invitations[0]?.detection.metadata).toHaveLength(1);
  expect(invitations[1]?.detection.metadata).toHaveLength(2);
}, 90000);

test("punctuation inside a quoted assignment belongs to the credential", async () => {
  const input = 'curl -H "X-API-Key: demo_tide!" localhost';
  const spans = await detectContext(input);
  expect(spans.map(({ start, end }) => input.slice(start, end))).toEqual(["demo_tide!"]);
});
