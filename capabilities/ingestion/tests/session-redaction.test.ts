import { expect, test } from "vite-plus/test";
import { DisclosureCheck } from "../operations/redaction/propagation.ts";
import { redactSession } from "../operations/redaction/session.ts";

const text = (input: string) => ({ kind: "text", input }) as const;
const action = (data: unknown) => ({ kind: "data", input: JSON.stringify(data) }) as const;
const feedback = (data: unknown) => ({ kind: "result", input: JSON.stringify(data) }) as const;
const textBlocks = (...lines: string[]) =>
  feedback({ content: lines.map((line) => ({ type: "text", text: line })) });
const noProviders = async () => [];

test.each([
  ['"password":" demo tide"', " demo tide"],
  ["'password':' demo_tide'", " demo_tide"],
  [String.raw`"password=demo_tide\"`, String.raw`demo_tide\"`],
  [String.raw`"Authorization: demo_tide\"" localhost`, String.raw`demo_tide\"`],
  [String.raw`"password=demo\"tide"`, String.raw`demo\"tide`],
  ["'password=demo'tide'", "demo'tide"],
  ['password=demo_tide"', 'demo_tide"'],
  ['"password":demo_tide"', 'demo_tide"'],
  ["\"password=demo_tide'", "demo_tide'"],
  ["password=``demo```tide``", "demo```tide"],
  ['Authorization: "demo[1234]tide"\n  fold_tail\nWarning: retry', "fold_tail"],
  ['password="demo[1234]tide"', "demo[1234]tide"],
  ['password="[fictional]"', "[fictional]"],
  ['Authorization: "demo[1234]tide"', "demo[1234]tide"],
  ["Authorization: ``demo_tide``", "demo_tide"],
  ["password=``demo_tide``", "demo_tide"],
  ["password=```two words```", "two words"],
  ["password=``demo`tide``", "demo`tide"],
  ["password=`demo_tide`", "demo_tide"],
  ["password: `two words`", "two words"],
  ["password=demo_tide.", "demo_tide"],
  ["password=*demo*tide", "*demo*tide"],
  ["password=demo_tide[1234]", "demo_tide[1234]"],
  ["password=[1234]demo_tide", "[1234]demo_tide"],
  ["Use `password=demo_tide`.", "demo_tide"],
  ["**Authorization**: demo_tide", "demo_tide"],
  ["**Authorization:** demo_tide", "demo_tide"],
  ["**Cookie:** sid=demo_tide; role=basic", "demo_tide"],
  ["__Cookie__: sid=demo_tide; role=basic", "demo_tide"],
  ["X-Forwarded-Cookie: sid=demo_tide; role=basic", "demo_tide"],
  ["`Authorization: demo_tide`", "demo_tide"],
  ["Bearer demo_tide.", "demo_tide"],
])("prose delimiters do not conceal copies of %s", async (assignment, value) => {
  using disclosure = new DisclosureCheck();
  const echo = "echo " + value;
  const { records } = await redactSession([text(echo), text(assignment)], noProviders, {
    disclosure,
  });
  expect(records[0]?.preview).toBe("echo [REDACTED]");
  expect(records[1]?.preview).not.toContain(value.split(" ").at(-1));
  expect(await disclosure.matches(echo, false)).toBe(true);
});

test.each([
  [text('"Authorization:" demo_tide'), '"Authorization:" [REDACTED]'],
  [text('"Cookie:" sid=demo_tide'), '"Cookie:" [REDACTED]'],
  [text("'X-API-Key:' demo_tide"), "'X-API-Key:' [REDACTED]"],
  [text('curl -H"X-API-Key: demo_tide" localhost'), 'curl -H"X-API-Key: [REDACTED]" localhost'],
  [text("curl -H 'X-API-Key: demo_tide'|cat"), "curl -H 'X-API-Key: [REDACTED]'|cat"],
  [text("curl -H 'X-API-Key: demo_tide' localhost"), "curl -H 'X-API-Key: [REDACTED]' localhost"],
  [
    text('curl -H "Authorization: demo_tide" localhost'),
    'curl -H "Authorization: [REDACTED]" localhost',
  ],
  [text('"password=demo_tide"'), '"password=[REDACTED]"'],
  [text('password=["demo_tide"]'), "password=[REDACTED]"],
  [text("pre-shared key: demo_tide"), "pre-shared key: [REDACTED]"],
  [text('{"pre_shared_key":"demo_tide"}'), '{"pre_shared_key":"[REDACTED]"}'],
  [action({ preSharedKey: "demo_tide" }), '{"preSharedKey":"[REDACTED]"}'],
  [text('password=`["demo_tide"]`'), "password=`[REDACTED]`"],
  [action({ password: '["demo_tide"]' }), '{"password":"[REDACTED]"}'],
  [action({ password: ' \t["demo\\u005ftide"]\r\n' }), '{"password":"[REDACTED]"}'],
  [text('credentials={"pass":"demo\\u005ftide"}'), "credentials=[REDACTED]"],
  [text('{"password":["demo_tide"]}'), '{"password":["[REDACTED]"]}'],
  [action({ password: ["demo_tide"] }), '{"password":["[REDACTED]"]}'],
  [action({ password: { password: "demo_tide" } }), '{"password":{"password":"[REDACTED]"}}'],
  [text("**Password:** demo_tide"), "**Password:** [REDACTED]"],
  [text("**Password**: demo_tide"), "**Password**: [REDACTED]"],
  [text("password: **demo_tide**"), "password: **[REDACTED]**"],
  [text("`password=demo_tide`"), "`password=[REDACTED]`"],
  [text('**Password:** ["demo_tide"]'), "**Password:** [REDACTED]"],
])(
  "credential fields protect decoded copies and identify earlier disclosures (%#)",
  async (input, expected) => {
    using disclosure = new DisclosureCheck();
    const echo = text("retry demo_tide after 30s");
    const { records } = await redactSession([echo, input, echo], noProviders, { disclosure });
    const masked = "retry [REDACTED] after 30s";
    expect(records.map((record) => record.preview)).toEqual([masked, expected, masked]);
    expect(await disclosure.matches(echo.input, false)).toBe(true);
    expect(await disclosure.matches(masked, false)).toBe(false);
  },
);

test("a JSON-looking fragment inside a bare password stays part of the credential", async () => {
  using disclosure = new DisclosureCheck();
  const echo = text("earlier demo_tide[1234]oops");
  const assignment = text('password=demo_tide[1234]oops; retry {"count":1234}');
  const { records } = await redactSession([echo, assignment, echo], noProviders, { disclosure });
  expect(records.map((record) => record.preview)).toEqual([
    "earlier [REDACTED]",
    'password=[REDACTED]; retry {"count":1234}',
    "earlier [REDACTED]",
  ]);
  expect(await disclosure.matches(echo.input, false)).toBe(true);
  expect(await disclosure.matches("earlier demo_tide", false)).toBe(false);
});

test("identical MCP blocks retain distinct reasons for masking", async () => {
  const input = textBlocks("demo_tide", "Authorization: Bearer", "demo_tide");
  const { records } = await redactSession([input], noProviders);
  expect(records[0]?.redactions).toMatchObject([
    { at: "/content/0/text", reason: "Copy of a credential in this session" },
    { at: "/content/2/text", reason: "Credential in context" },
  ]);
});

test("a later Action protects earlier Feedback and every subsequent copy in this session", async () => {
  const value = "example_tide";
  const first = feedback({ content: [{ type: "text", text: "🧭 " + value }] });
  const session = await redactSession(
    [first, action({ password: value }), text(value + " + " + value)],
    noProviders,
  );
  expect(session.records.map((r) => r.preview)).toEqual([
    first.input.replace(value, "[REDACTED]"),
    '{"password":"[REDACTED]"}',
    "[REDACTED] + [REDACTED]",
  ]);
  expect(session.records[0]?.redactions).toMatchObject([
    { at: "/content/0/text", start: 3, end: 15, category: "credential" },
  ]);
  expect(JSON.stringify(session)).not.toContain(value);
  expect((await redactSession([first], noProviders)).records[0]?.preview).toBe(first.input);
});

test("masks suspected values and their copies, retaining safe locations", async () => {
  const value = "ref_mock_1";
  const inputs = [
    text("🧭 " + value),
    action({ authentication: value }),
    feedback({ structuredContent: { "a/b~": value } }),
    action({ authentication: "ref_mock_2" }),
  ];
  const session = await redactSession(inputs, noProviders);
  expect(JSON.stringify(session)).not.toContain("ref_mock");
  expect(session.records.map((r) => r.preview)).toEqual(
    inputs.map((i) => i.input.replace(/ref_mock_[12]/, "[REDACTED]")),
  );
  expect(session.records.flatMap((r) => r.redactions)).toMatchObject([
    {
      at: "",
      start: 3,
      end: 13,
      possible: true,
      reason: "Copy of a possible credential in this session",
    },
    { at: "/authentication", start: 0, end: 10, possible: true },
    { at: "/structuredContent/a~1b~0", start: 0, end: 10, possible: true },
    { at: "/authentication", start: 0, end: 10, possible: true },
  ]);
  expect(Object.keys(session)).toEqual(["records"]);
});

test("recognizes earlier disclosures of suspected values even if previously acknowledged", async () => {
  using disclosure = new DisclosureCheck();
  await redactSession([action({ authentication: "ref_mock_1" })], noProviders, { disclosure });
  expect(await disclosure.matches("Echo ref_mock_1", false)).toBe(true);
  expect(await disclosure.matches("Echo [REDACTED]", false)).toBe(false);
});

test("permanent evidence overrides an earlier suspicion and overlapping copies", async () => {
  const session = await redactSession(
    [action({ authentication: "ababa" }), text("abababa"), action({ password: "aba" })],
    noProviders,
  );
  expect(session.records.map((r) => r.preview)).toEqual([
    '{"authentication":"[REDACTED]"}',
    "[REDACTED]",
    '{"password":"[REDACTED]"}',
  ]);
});

test("matches decoded values both ways across JSON escapes without rewriting nearby text", async () => {
  const secret = 'demo"word';
  const encoded = String.raw`body {"password":"demo\u0022word","id":9007199254740993}`;
  const variant = JSON.stringify(JSON.stringify({ note: secret }));
  const session = await redactSession(
    [text("🪁 " + secret), text(encoded), text(variant)],
    noProviders,
  );
  expect(session.records.map((r) => r.preview)).toEqual([
    "🪁 [REDACTED]",
    'body {"password":"[REDACTED]","id":9007199254740993}',
    JSON.stringify(JSON.stringify({ note: "[REDACTED]" })),
  ]);
  const suspect = String.raw`{"authentication":"demo\u0022word"}`;
  const review = await redactSession([text(variant), text(suspect), text(secret)], noProviders);
  expect(review.records.map((r) => r.preview)).toEqual([
    JSON.stringify(JSON.stringify({ note: "[REDACTED]" })),
    '{"authentication":"[REDACTED]"}',
    "[REDACTED]",
  ]);
});

test("appends inspect all history to mask new and earlier copies", async () => {
  const existing = [
    text("newly_protected"),
    action({ authentication: "ref_obsolete" }),
    action({ authentication: "ref_again" }),
  ];
  const inputs = [...existing, action({ password: "newly_protected" }), text("ref_again")];
  const result = await redactSession(inputs, noProviders);
  expect(result.records.map((r) => r.preview)).toEqual([
    "[REDACTED]",
    '{"authentication":"[REDACTED]"}',
    '{"authentication":"[REDACTED]"}',
    '{"password":"[REDACTED]"}',
    "[REDACTED]",
  ]);
});

test("does not include input fragments in errors from malformed structured Records", async () => {
  await expect(
    redactSession([{ kind: "data", input: '{"example":secret_value}' }], noProviders),
  ).rejects.toThrow(/^Invalid structured Record$/);
});

test("protects literal values containing JSON syntax even when another copy is a suspected credential", async () => {
  const secret = "abc[1234]def";
  const result = await redactSession(
    [text("🪁 " + secret), action({ authentication: secret }), action({ password: secret })],
    noProviders,
  );
  expect(JSON.stringify(result)).not.toContain(secret);
});

test("copies in split MCP documents use the same decoded fields as direct detections", async () => {
  const result = await redactSession(
    [
      feedback({
        content: [
          { type: "text", text: '{"note":' },
          { type: "text", text: String.raw`"a\u0062cef"}` },
        ],
      }),
      action({ password: "abcef" }),
    ],
    noProviders,
  );
  expect(result.records[0]?.preview).toBe(
    feedback({
      content: [
        { type: "text", text: '{"note":' },
        { type: "text", text: '"[REDACTED]"}' },
      ],
    }).input,
  );
});

test("numeric credentials protect exact numeric copies and leave unrelated IDs precise", async () => {
  const session = await redactSession(
    [
      action({ code: 123456, id: 1234567 }),
      text('payload {"code":123456}'),
      text('{"password":123456,"token":"example_xyz"}'),
      text("123456 example_xyz"),
    ],
    noProviders,
  );
  expect(session.records.map((r) => r.preview)).toEqual([
    '{"code":"[REDACTED]","id":1234567}',
    "payload [OMITTED]",
    "[OMITTED]",
    "[REDACTED] [REDACTED]",
  ]);
});

test("recognizes the credential in structured Authorization and connection strings independently of the prefix", async () => {
  const result = await redactSession(
    [
      text("demo_tide demo_sail"),
      action({ headers: [{ name: "Authorization", value: "Bearer demo_tide" }] }),
      text("postgres://demo:demo_sail@db.invalid/main"),
    ],
    noProviders,
  );
  expect(result.records[0]?.preview).toBe("[REDACTED] [REDACTED]");
});

test("disambiguates copied keys without leaking values into paths or dropping siblings", async () => {
  const args = action({ ref_one: "a", ref_two: "b" });
  const result = await redactSession(
    [args, action({ authentication: "ref_one" }), action({ authentication: "ref_two" })],
    noProviders,
  );
  expect(JSON.stringify(result)).not.toContain("ref_");
  expect(result.records[0]?.preview).toBe('{"[REDACTED]":"a","[REDACTED] 2":"b"}');
  expect(result.records[0]?.redactions).toMatchObject([
    { at: "", keyIndex: 0 },
    { at: "", keyIndex: 1 },
  ]);
});

test("protects a possible credential copied across MCP text blocks", async () => {
  const result = await redactSession(
    [
      action({ authentication: "alpha\nbeta" }),
      feedback({
        content: [
          { type: "text", text: "alpha" },
          { type: "text", text: "beta" },
        ],
      }),
    ],
    noProviders,
  );
  expect(result.records[1]?.redactions).toMatchObject([
    { at: "/content/0/text", possible: true },
    { at: "/content/1/text", possible: true },
  ]);
  expect(JSON.stringify(result)).not.toMatch(/alpha|beta/);
});

test("masks the entire overlapping credential across split copies", async () => {
  const result = await redactSession(
    [
      action({ authentication: "alpha\nbeta" }),
      action({ password: "beta" }),
      feedback({
        content: [
          { type: "text", text: "alpha" },
          { type: "text", text: "beta" },
        ],
      }),
    ],
    noProviders,
  );
  expect(JSON.stringify(result)).not.toMatch(/alpha|beta/);
  expect(result.records[2]?.preview).toBe(
    feedback({
      content: [
        { type: "text", text: "[REDACTED]" },
        { type: "text", text: "[REDACTED]" },
      ],
    }).input,
  );
});

test("a signed URL protects encoded and decoded copies in other Records", async () => {
  const raw = "demo%2Btest%2Fvalue%3D";
  const earlier = feedback({ content: [{ type: "text", text: "📦 demo+test/value=" }] });
  const link = action({ url: "/report?x-amz-signature=" + raw + "&expires=123" });
  const result = await redactSession(
    [earlier, link, text("copied " + raw), action({ authentication: "demo+test/value" })],
    noProviders,
  );
  expect(result.records.map((r) => r.preview)).toEqual([
    earlier.input.replace("demo+test/value=", "[REDACTED]"),
    link.input.replace(raw, "[REDACTED]"),
    "copied [REDACTED]",
    '{"authentication":"[REDACTED]"}',
  ]);
  expect(JSON.stringify(result)).not.toContain("demo");
});

test("whole-field masks and shell escaping still protect standalone signatures", async () => {
  const result = await redactSession(
    [
      text("trace masked+value shell/value nested=value"),
      action({ credentials: "/a?sig=masked%2Bvalue&se=2" }),
      text("curl /a?sp=r\\&sig=shell%2Fvalue\\&se=2"),
      text('password={"link":"/a?sig=nested%3Dvalue"}'),
    ],
    noProviders,
  );
  expect(result.records[0]?.preview).toBe("trace [REDACTED] [REDACTED] [REDACTED]");
  expect(result.records[2]?.preview).toBe("curl /a?sp=r\\&sig=[REDACTED]\\&se=2");
});

test("finds signatures after an MCP block boundary without masking unrelated words", async () => {
  const content = ["GET /a?sp=r&sig=", "demo%2Btest%3D&se=2", "Next text block"].map((line) => ({
    type: "text",
    text: line,
  }));
  const result = await redactSession(
    [feedback({ content }), text("example /a?sig=x&signature=%20"), text("copy demo+test=")],
    noProviders,
  );
  expect(result.records.map((r) => r.preview)).toEqual([
    feedback({ content }).input.replace("demo%2Btest%3D", "[REDACTED]"),
    "example /a?sig=[REDACTED]&signature=[REDACTED]",
    "copy [REDACTED]",
  ]);
});

test("response attributes survive in structured and embedded headers while cookie copies stay masked", async () => {
  const attrs =
    "Domain=.example.test; Path=/admin; Max-Age=3600; Expires=Wed, 21 Oct 2037 07:28:00 GMT; SameSite=None; Secure; HttpOnly; Partitioned";
  const response = 'sid="fictional_opaque=="; ' + attrs;
  const publicHeader = "[REDACTED]; " + attrs;
  const input = feedback({
    structuredContent: { headers: { "Set-Cookie": [response, "session=demo_second; Secure"] } },
    content: [{ type: "text", text: JSON.stringify({ name: "set-cookie", value: response }) }],
  });
  const result = await redactSession(
    [text("📦 fictional_opaque=="), input, action({ authentication: "demo_second" })],
    noProviders,
  );
  expect(result.records.map((r) => r.preview)).toEqual([
    "📦 [REDACTED]",
    feedback({
      structuredContent: { headers: { "Set-Cookie": [publicHeader, "[REDACTED]; Secure"] } },
      content: [
        { type: "text", text: JSON.stringify({ name: "set-cookie", value: publicHeader }) },
      ],
    }).input,
    '{"authentication":"[REDACTED]"}',
  ]);
});

test("cookie boundaries protect individual copies without treating attributes as credentials", async () => {
  const rows = [
    "Set-Cookie: sid=opaque_one; Path=/admin; Priority=High; Secure",
    "Set-Cookie: sid=opaque_two; Path=/; Secure, sid=opaque_three; Path=/",
    "Set-Cookie: sid=opaque_four; Secure; a",
    "curl -H 'Cookie: sid=opaque_five' localhost",
    "High latency at /admin",
    "opaque_one opaque_two opaque_three opaque_four opaque_five",
  ];
  const result = await redactSession(rows.map(text), noProviders);
  const saved = result.records.map((r) => r.preview);
  expect(saved[0]).toBe("Set-Cookie: [REDACTED]; Path=/admin; Priority=High; Secure");
  expect(saved[3]).toBe("curl -H 'Cookie: [REDACTED]' localhost");
  expect(saved[4]).toBe(rows[4]);
  expect(saved[5]).toBe(Array(5).fill("[REDACTED]").join(" "));
});

test("masks repeated join codes without masking a public team ID", async () => {
  const code = "PINE-83LQ-5JZA";
  const inputs = [
    text("🌱 The invitation shows a join code of " + code + ". Can anyone join?"),
    text("The public directory ID is TEAM-3B7N-8DXP."),
    text("I see join code " + code + " in the dialog."),
    text("The directory ID and join code differ."),
  ];
  const result = await redactSession(inputs, noProviders);
  expect(result.records.flatMap((r) => r.redactions)).toMatchObject([
    { at: "", reason: "Possible invitation code" },
    { at: "", reason: "Possible invitation code" },
  ]);
  expect(result.records.map((r) => r.preview)).toEqual(
    inputs.map((i) => i.input.replace(code, "[REDACTED]")),
  );
  expect(JSON.stringify(result)).not.toContain(code);
});

test("invitation fields mask their values in MCP and embedded JSON, independently of public IDs", async () => {
  const inputs = [
    action({ inviteCode: "orchid", teamId: "WAVE-3481" }),
    feedback({ structuredContent: { join_code: 428156, publicCode: 671289 } }),
    text(String.raw`response {"invitation-code":"ALP\u0048A-84","traceId":"PINE-34"}`),
  ];
  const result = await redactSession(inputs, noProviders);
  expect(result.records.map((record) => record.preview)).toEqual([
    '{"inviteCode":"[REDACTED]","teamId":"WAVE-3481"}',
    '{"structuredContent":{"join_code":"[REDACTED]","publicCode":671289}}',
    'response {"invitation-code":"[REDACTED]","traceId":"PINE-34"}',
  ]);
});

test("numeric invitations retain valid embedded JSON and surrounding evidence", async () => {
  const payload = '{"joinCode":428156,"publicCode":671289}';
  const copy = '{"input":428156,"count":3}';
  const inputs = [text("response " + payload), text("request " + JSON.stringify(copy))];
  const result = await redactSession(inputs, noProviders);
  expect(result.records.map((r) => r.preview)).toEqual([
    'response {"joinCode":"[REDACTED]","publicCode":671289}',
    "request " + JSON.stringify('{"input":"[REDACTED]","count":3}'),
  ]);
  expect(result.records.flatMap((r) => r.redactions)).toMatchObject([
    { reason: "Possible invitation code" },
    { reason: "Copy of a possible credential in this session" },
  ]);

  const confirmed = await redactSession([...inputs, action({ password: 428156 })], noProviders);
  expect(confirmed.records.map((r) => r.preview)).toEqual([
    "response [OMITTED]",
    'request "[OMITTED]"',
    '{"password":"[REDACTED]"}',
  ]);
});

test("an MCP invitation split after the label protects an earlier copy and yields to a password", async () => {
  const code = "WAVE-4Y8P";
  const blocks = feedback({
    content: [
      { type: "text", text: "Invitation code:" },
      { type: "text", text: code },
    ],
  });
  const inputs = [text("Echo " + code), blocks];
  const review = await redactSession(inputs, noProviders);
  expect(review.records.flatMap((r) => r.redactions)).toMatchObject([
    { at: "", possible: true },
    { at: "/content/1/text", possible: true },
  ]);
  expect(JSON.stringify(review)).not.toContain(code);
  const masked = await redactSession([...inputs, action({ password: code })], noProviders);
  expect(masked.records.map((r) => r.preview).join("")).not.toContain(code);
});

test("an SMS passcode protects every copy without hiding an error code or expiry time", async () => {
  const inputs = [
    text("The clipboard contains 012873."),
    text("📱 Your one-time passcode is 012873. It expires in 60 seconds."),
    text("I never received the one-time passcode. The error code is 053192."),
    action({ entered: "012873", retryIn: 60 }),
  ];
  const result = await redactSession(inputs, noProviders);
  const expected = inputs.map(({ input }) => input.replace("012873", "[REDACTED]"));
  expect(result.records.map((r) => r.preview)).toEqual(expected);
  expect(JSON.stringify(result)).not.toContain("012873");
});

test("one-time passcodes in Actions and Feedback and their echoes stay masked", async () => {
  const inputs = [
    action({ oneTimePasscode: "008531", errorCode: "008532", otpExpiresIn: 1200 }),
    feedback({ structuredContent: { otp: 429036, requestId: 429037 } }),
    text(String.raw`Trace {"verification_code":"032\u003889","status":"sent"}`),
    feedback({
      content: [
        { type: "text", text: "One-time code:" },
        { type: "text", text: "839274. Retry in 60 seconds." },
      ],
    }),
    text("Echoes 008531 429036 032889 839274"),
  ];
  const result = await redactSession(inputs, noProviders);
  expect(result.records.map((r) => r.preview)).toEqual([
    '{"oneTimePasscode":"[REDACTED]","errorCode":"008532","otpExpiresIn":1200}',
    '{"structuredContent":{"otp":"[REDACTED]","requestId":429037}}',
    'Trace {"verification_code":"[REDACTED]","status":"sent"}',
    inputs[3]!.input.replace("839274", "[REDACTED]"),
    "Echoes [REDACTED] [REDACTED] [REDACTED] [REDACTED]",
  ]);
});

test("grouped passcodes protect both the displayed and compact values", async () => {
  const inputs = [
    action({ typed: "038496", otp: " 472801 " }),
    text("One‑time code: **038 496**. Error code: 038495."),
    text("4571-0831 is your login code. Echo 45710831."),
    action({ otp: "740-821", duration: 7200 }),
    text("Copied 740821"),
  ];
  const result = await redactSession(inputs, noProviders);
  expect(result.records.map((r) => r.preview)).toEqual([
    '{"typed":"[REDACTED]","otp":" [REDACTED] "}',
    "One‑time code: **[REDACTED]**. Error code: 038495.",
    "[REDACTED] is your login code. Echo [REDACTED].",
    '{"otp":"[REDACTED]","duration":7200}',
    "Copied [REDACTED]",
  ]);
});

test("reformatting one-time passwords cannot expose a copy", async () => {
  const inputs = [
    action({ oneTimePassword: "401-286", typed: "401286" }),
    text("Echo 401 286. HTTP 401. OTP: 291048."),
    text("Copied 291-048"),
    action({ authentication: "291 048" }),
  ];
  const result = await redactSession(inputs, noProviders);
  expect(result.records.map((r) => r.preview)).toEqual([
    '{"oneTimePassword":"[REDACTED]","typed":"[REDACTED]"}',
    "Echo [REDACTED]. HTTP 401. OTP: [REDACTED].",
    "Copied [REDACTED]",
    '{"authentication":"[REDACTED]"}',
  ]);
});

test("credential containers keep their mask and inspect nested header values", async () => {
  const values = {
    credentials: {
      Authorization: "Bearer mock_bearer_359",
      headers: [{ name: "cookie", value: "sid=mock_cookie_403" }],
      "Set-Cookie": ["sid=mock_session_506; Path=/private; Secure"],
      opaque: "mock_other_840",
    },
    status: "retry",
  };
  const expected = JSON.stringify({
    credentials: {
      Authorization: "[REDACTED]",
      headers: [{ name: "[REDACTED]", value: "[REDACTED]" }],
      "Set-Cookie": ["[REDACTED]"],
      opaque: "[REDACTED]",
    },
    status: "retry",
  });
  const echo = text("mock_bearer_359 mock_cookie_403 mock_session_506 mock_other_840");
  for (const input of [action(values), text(JSON.stringify(values))]) {
    const session = await redactSession([echo, input, echo], noProviders);
    const hidden = "[REDACTED] [REDACTED] [REDACTED] [REDACTED]";
    expect(session.records.map((r) => r.preview)).toEqual([hidden, expected, hidden]);
  }
});

test("nested detections inside serialized credentials protect decoded echoes across Records", async () => {
  const packed = String.raw`{"token":"mock\u005finner_368","status":"public-trace"}`;
  const inputs = [
    action({ authentication: "mock_inner_368" }),
    action({ credentials: JSON.stringify(packed), trace: "public-trace" }),
    text("Later mock_inner_368 public-trace"),
  ];
  const session = await redactSession(inputs, noProviders);
  expect(session.records.map((r) => r.preview)).toEqual([
    '{"authentication":"[REDACTED]"}',
    '{"credentials":"[REDACTED]","trace":"public-trace"}',
    "Later [REDACTED] public-trace",
  ]);
});

test("a suspected value inside a masked credential document protects copies", async () => {
  const result = await redactSession(
    [text("Earlier mock_review_498"), text('credentials: {"authentication":"mock_review_498"}')],
    noProviders,
  );
  expect(result.records.map((r) => r.preview)).toEqual([
    "Earlier [REDACTED]",
    "credentials: [REDACTED]",
  ]);
});

test("nested detection respects request cookie boundaries and preserves ordinary text", async () => {
  const request = action({
    credentials: { Cookie: 'token=a; prefs={"password":"mock_inside_594"}' },
  });
  const result = await redactSession(
    [text("Request completed after transaction."), request, text("Again mock_inside_594")],
    noProviders,
  );
  expect(result.records.map((r) => r.preview)).toEqual([
    "Request completed after transaction.",
    '{"credentials":{"Cookie":"[REDACTED]"}}',
    "Again [REDACTED]",
  ]);
});

test("nested detection keeps the header label through wrappers in data and JSON", async () => {
  const values = {
    Cookie: { value: "sid=demo_request_374" },
    "Set-Cookie": { value: "sid=demo_response_220; Path=/admin; Secure" },
    Authorization: { value: "Basic demo_basic_514" },
    oneTimePassword: { value: "413-619" },
    credentials: { Cookie: { value: "sid=demo_deep_231" } },
  };
  const expected = JSON.stringify({
    Cookie: { value: "[REDACTED]" },
    "Set-Cookie": { value: "[REDACTED]; Path=/admin; Secure" },
    Authorization: { value: "[REDACTED]" },
    oneTimePassword: { value: "[REDACTED]" },
    credentials: { Cookie: { value: "[REDACTED]" } },
  });
  const echo = text("demo_request_374 demo_response_220 demo_basic_514 demo_deep_231 413619");
  for (const input of [action(values), text(JSON.stringify(values))]) {
    const session = await redactSession([echo, input, echo], noProviders);
    const hidden = Array(5).fill("[REDACTED]").join(" ");
    expect(session.records.map((r) => r.preview)).toEqual([hidden, expected, hidden]);
  }
});

test("numeric authentication fields mask possible credentials and retain nearby IDs", async () => {
  const result = await redactSession(
    [
      action({ authentication: 433493, id: 4334931 }),
      text('response {"authentication":758294,"count":3}'),
      text("retry 433493 and 758294"),
    ],
    noProviders,
  );
  expect(result.records.map((r) => r.preview)).toEqual([
    '{"authentication":"[REDACTED]","id":4334931}',
    'response {"authentication":"[REDACTED]","count":3}',
    "retry [REDACTED] and [REDACTED]",
  ]);
});

test("short credential copies require identifier boundaries in prose and decoded fields", async () => {
  using disclosure = new DisclosureCheck();
  const session = await redactSession(
    [
      text("Retry in the planning window. /join?ref=in"),
      action({ password: "in", inside: "in", meeting: "check-in", ref: "in_box" }),
      text(String.raw`payload {"id":"p\u0069n","echo":"\u0069n"}`),
      text("in漢 𐐀in in٣ éin in\u0301 a-in in_b (in)"),
    ],
    noProviders,
    { disclosure },
  );
  expect(session.records.map((r) => r.preview)).toEqual([
    "Retry [REDACTED] the planning window. /join?ref=[REDACTED]",
    '{"password":"[REDACTED]","inside":"[REDACTED]","meeting":"check-in","ref":"in_box"}',
    String.raw`payload {"id":"p\u0069n","echo":"[REDACTED]"}`,
    "in漢 𐐀in in٣ éin in\u0301 a-in in_b ([REDACTED])",
  ]);
  expect(await disclosure.matches("planning window", false)).toBe(true);
});

test("copies of one to three Unicode code points respect identifiers while four still match inside them", async () => {
  const session = await redactSession(
    [
      action({ authentication: "a", password: "𐐀xy", token: "test" }),
      text("a save failed. 𐐀xy check𐐀xy. latest test"),
    ],
    noProviders,
  );
  expect(session.records.map((r) => r.preview)).toEqual([
    '{"authentication":"[REDACTED]","password":"[REDACTED]","token":"[REDACTED]"}',
    "[REDACTED] save failed. [REDACTED] check𐐀xy. la[REDACTED] [REDACTED]",
  ]);
});

test("one-digit copies stay out of unrelated identifiers and error codes", async () => {
  const session = await redactSession(
    [action({ authentication: 1, id: 127 }), text("Retry 1 after HTTP 401. #127")],
    noProviders,
  );
  expect(session.records.map((r) => r.preview)).toEqual([
    '{"authentication":"[REDACTED]","id":127}',
    "Retry [REDACTED] after HTTP 401. #127",
  ]);
});

test.each(["-", "...", " ", "=", "++", "$"])(
  "short punctuation and whitespace %j match only complete fields, including individual MCP blocks",
  async (value) => {
    using disclosure = new DisclosureCheck();
    const message = "Left " + value + " right";
    const reply = textBlocks(message, value);
    const result = await redactSession(
      [
        action({ password: value }),
        text(message),
        action({ note: value }),
        reply,
        text(JSON.stringify({ note: value })),
      ],
      noProviders,
      { disclosure },
    );
    expect(result.records.map((r) => r.preview)).toEqual([
      '{"password":"[REDACTED]"}',
      message,
      '{"note":"[REDACTED]"}',
      textBlocks(message, "[REDACTED]").input,
      '{"note":"[REDACTED]"}',
    ]);
    expect(await disclosure.matches(message, false)).toBe(true);
  },
);

test("short symbols stay masked when standalone and Unicode punctuation requires a full field", async () => {
  const result = await redactSession(
    [action({ password: "🔐", authentication: "…" }), text("Echo 🔐. Next … last."), text("…")],
    noProviders,
  );
  expect(result.records.map((r) => r.preview)).toEqual([
    '{"password":"[REDACTED]","authentication":"[REDACTED]"}',
    "Echo [REDACTED]. Next … last.",
    "[REDACTED]",
  ]);
});

test("an MCP block containing JSON punctuation belongs to the surrounding document", async () => {
  const input = textBlocks('{"a":1', ",", '"b":2,"note":","}', ",");
  const result = await redactSession([action({ password: "," }), input], noProviders);
  expect(result.records[1]?.preview).toBe(
    textBlocks('{"a":1', ",", '"b":2,"note":"[REDACTED]"}', "[REDACTED]").input,
  );
});
