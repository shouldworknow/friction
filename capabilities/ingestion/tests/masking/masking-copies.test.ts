import { describe, expect, test } from "vite-plus/test";
import { redactSession } from "../../operations/redaction/index.ts";
import { blocks, data, findNothing, maskSession, result, text } from "../../testing/masking.ts";

const encoded = (value: string) => JSON.stringify(JSON.stringify({ note: value }));

describe("a copy of a credential", () => {
  test("is masked before and after the credential, wherever the session repeats it", async () => {
    const previews = await maskSession(
      blocks("🧭 demo_tide"),
      data({ password: "demo_tide", demo_tide: ["demo_tide"] }),
      text("demo_tide + token=demo_sail"),
    );

    expect(previews).toEqual([
      blocks("🧭 [REDACTED]").input,
      '{"password":"[REDACTED]","[REDACTED]":["[REDACTED]"]}',
      "[REDACTED] + token=[REDACTED]",
    ]);
  });

  test("stays visible in a session that doesn't name the credential", async () => {
    expect(await maskSession(text("demo_tide"))).toEqual(["demo_tide"]);
  });

  test("is masked when only one of the two is escaped", async () => {
    const previews = await maskSession(
      text('🪁 demo"tide'),
      text(encoded('demo"tide')),
      text(String.raw`body {"password":"demo\u0022tide"}`),
    );

    expect(previews).toEqual([
      "🪁 [REDACTED]",
      encoded("[REDACTED]"),
      'body {"password":"[REDACTED]"}',
    ]);
  });

  test("is masked when the credential looks like JSON", async () => {
    const value = 'demo[1234]["tide"]';

    const previews = await maskSession(text(`🪁 ${value}`), data({ password: value }));

    expect(previews[0]).toBe("🪁 [REDACTED]");
  });

  test("is masked across text blocks, inside or outside a document they share", async () => {
    const previews = await maskSession(
      data({ password: "alpha\nbeta", token: "abcef" }),
      blocks("Got alpha", "beta now"),
      blocks('{"note":', String.raw`"a\u0062cef"}`),
    );

    expect(previews.slice(1)).toEqual([
      blocks("Got [REDACTED]", "[REDACTED] now").input,
      blocks('{"note":', '"[REDACTED]"}').input,
    ]);
  });

  test("that overlaps another is masked with it", async () => {
    const previews = await maskSession(
      text("abababa"),
      data({ authentication: "ababa", password: "aba" }),
    );

    expect(previews[0]).toBe("[REDACTED]");
  });
});

// Text that was cut off can end in half of a character, or start with one.
describe("a copy of a credential that holds half of a character", () => {
  const [firstHalf, secondHalf] = ["🧭".slice(0, 1), "🧭".slice(1)];

  test("is masked with the whole character", async () => {
    const previews = await maskSession(
      data({ password: `demo_tide${firstHalf}`, token: `${secondHalf}demo_sail` }),
      text("Saw demo_tide🧭 and 🧭demo_sail."),
      text(encoded("demo_tide🧭 today")),
      text(String.raw`{"note":"demo_tide\ud83e\udded today"}`),
    );

    expect(previews.slice(1)).toEqual([
      "Saw [REDACTED] and [REDACTED].",
      encoded("[REDACTED] today"),
      '{"note":"[REDACTED] today"}',
    ]);
  });

  test("is masked before more text even if it's short, because it ends within the character", async () => {
    const previews = await maskSession(
      data({ password: `ab${firstHalf}`, token: `${secondHalf}cd` }),
      text("Saw ab🧭x and x🧭cd, not xab🧭 or 🧭cdx."),
      text(String.raw`{"note":"ab\ud83e\uddedx"}`),
    );

    expect(previews.slice(1)).toEqual([
      "Saw [REDACTED]x and x[REDACTED], not xab🧭 or 🧭cdx.",
      '{"note":"[REDACTED]x"}',
    ]);
  });
});

describe("a copy of a number", () => {
  test("has to be the whole number", async () => {
    const previews = await maskSession(
      data({ code: 123456, id: 1234567 }),
      text('payload {"code":123456}'),
      text("123456"),
      data({ password: 123456 }),
    );

    expect(previews).toEqual([
      '{"code":"[REDACTED]","id":1234567}',
      "payload [OMITTED]",
      "[REDACTED]",
      '{"password":"[REDACTED]"}',
    ]);
  });

  test("that might be a credential is replaced without breaking its JSON", async () => {
    const copy = '{"input":428156,"count":3}';

    const previews = await maskSession(
      data({ joinCode: 428156 }),
      text(`request ${JSON.stringify(copy)}`),
    );

    expect(previews[1]).toBe(`request ${JSON.stringify('{"input":"[REDACTED]","count":3}')}`);
  });
});

test("a copy of a short credential is masked inside words only from four characters", async () => {
  const previews = await maskSession(
    data({ password: "𐐀xy", token: "test" }),
    text("𐐀xy check𐐀xy. latest test"),
  );

  expect(previews[1]).toBe("[REDACTED] check𐐀xy. la[REDACTED] [REDACTED]");
});

test("a copy of a short credential has to be a whole word, in any alphabet", async () => {
  const previews = await maskSession(
    data({ password: "in", inside: "in", meeting: "check-in", ref: "in_box" }),
    text("Retry in the planning window. /join?ref=in"),
    text(String.raw`payload {"id":"p\u0069n","echo":"\u0069n"}`),
    text("in漢 𐐀in in٣ éin in\u0301 a-in in_b (in)"),
  );

  expect(previews).toEqual([
    '{"password":"[REDACTED]","inside":"[REDACTED]","meeting":"check-in","ref":"in_box"}',
    "Retry [REDACTED] the planning window. /join?ref=[REDACTED]",
    String.raw`payload {"id":"p\u0069n","echo":"[REDACTED]"}`,
    "in漢 𐐀in in٣ éin in\u0301 a-in in_b ([REDACTED])",
  ]);
});

test("a copy of a short credential that is a digit stays out of other numbers", async () => {
  const previews = await maskSession(
    data({ authentication: 1, id: 127 }),
    text("Retry 1 after HTTP 401. #127"),
  );

  expect(previews).toEqual([
    '{"authentication":"[REDACTED]","id":127}',
    "Retry [REDACTED] after HTTP 401. #127",
  ]);
});

test.for(["-", "...", " ", "=", "++", "$", "…", "<>", "^", "`", "|", "~"])(
  "a copy of a short credential that is only the punctuation %j has to fill a field or a block",
  async (value) => {
    const message = `Left ${value} right`;

    const previews = await maskSession(
      data({ password: value }),
      text(message),
      data({ note: value }),
      blocks(message, value),
      text(JSON.stringify({ note: value })),
    );

    expect(previews.slice(1)).toEqual([
      message,
      '{"note":"[REDACTED]"}',
      blocks(message, "[REDACTED]").input,
      '{"note":"[REDACTED]"}',
    ]);
  },
);

test("a copy of a short credential that is a symbol is masked on its own", async () => {
  const previews = await maskSession(data({ password: "🔐" }), text("Echo 🔐. Next"));

  expect(previews[1]).toBe("Echo [REDACTED]. Next");
});

test("a copy of a short credential isn't found in the syntax of a document that spans several blocks", async () => {
  const [, preview] = await maskSession(
    data({ password: "," }),
    blocks('{"a":1', ",", '"b":2,"note":","}', ","),
  );

  expect(preview).toBe(blocks('{"a":1', ",", '"b":2,"note":"[REDACTED]"}', "[REDACTED]").input);
});

async function redactions(...inputs: Parameters<typeof redactSession>[0][number][]) {
  const { fields } = await redactSession(inputs, findNothing);
  return fields.map((field) => field.redactions);
}

const inContext = { category: "credential", reason: "Credential in context" };
const copied = { category: "credential", reason: "Copy of a credential in this session" };

describe("a mask", () => {
  test("says where it is in the original and why, but not what it hides", async () => {
    const found = await redactions(
      text("🪁 demo_tide"),
      result({ structuredContent: { "a/b~": "demo_tide" } }),
      data({ demo_tide: 1, password: "demo_tide" }),
    );

    expect(found).toEqual([
      [{ at: "", start: 3, end: 12, ...copied }],
      [{ at: "/structuredContent/a~1b~0", start: 0, end: 9, ...copied }],
      [
        { at: "", keyIndex: 0, start: 0, end: 9, ...copied },
        { at: "/password", start: 0, end: 9, ...inContext },
      ],
    ]);
  });

  test("of a possible credential says so, and so do its copies", async () => {
    const [field, copy] = await redactions(
      data({ authentication: "demo_tide" }),
      text("demo_tide"),
    );

    expect(field).toMatchObject([{ possible: true, reason: "Possible credential in context" }]);
    expect(copy).toMatchObject([
      { possible: true, reason: "Copy of a possible credential in this session" },
    ]);
  });

  test.for([
    { order: "before", suspectAt: 1 },
    { order: "after", suspectAt: 0 },
  ])("stops being a suspicion if the credential is confirmed $order it", async ({ suspectAt }) => {
    const inputs = [data({ password: "demo_tide" })];
    inputs.splice(suspectAt, 0, data({ authentication: "demo_tide" }));

    const found = await redactions(...inputs, text("demo_tide"));

    expect(found[suspectAt]).toEqual([{ at: "/authentication", start: 0, end: 9, ...copied }]);
    expect(found[2]).toEqual([{ at: "", start: 0, end: 9, ...copied }]);
  });

  test("of a value inside a confirmed credential isn't a suspicion", async () => {
    const [copy] = await redactions(
      text("demo_tide"),
      text('credentials: {"authentication":"demo_tide"}'),
    );

    expect(copy).toEqual([{ at: "", start: 0, end: 9, ...copied }]);
  });

  test("gives its own reason in each of several identical blocks", async () => {
    const [found] = await redactions(blocks("demo_tide", "Authorization: Bearer", "demo_tide"));

    expect(found).toEqual([
      { at: "/content/0/text", start: 0, end: 9, ...copied },
      { at: "/content/2/text", start: 0, end: 9, ...inContext },
    ]);
  });
});

test.for([
  { kind: "a signed link", message: "/a?sig=demo_tide", reason: "Signed URL signature" },
  { kind: "a passcode", message: "OTP: 048261", reason: "One-time passcode" },
  { kind: "an invitation", message: "join code K9XQ", reason: "Possible invitation code" },
  { kind: "an email address", message: "a@example.org", reason: "Email address" },
  { kind: "a home directory", message: "~/plan", reason: "Home directory path" },
])("a mask names $kind as its reason", async ({ message, reason }) => {
  expect(await redactions(text(message))).toMatchObject([[{ reason }]]);
});
