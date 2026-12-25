import { describe, expect, test } from "vite-plus/test";
import { data, example, mask, maskSession, text } from "../../testing/masking.ts";

const attributes =
  "Domain=.example.test; Path=/admin/a.b-c%20~d; Max-Age=-1; Expires=Wed, 21 Oct 2037 07:28:00 GMT; SameSite=None; Priority=High; Secure; HttpOnly; Partitioned";

describe("a request's cookies", () => {
  test.for([
    "Cookie: «session=demo_tide; other=demo_sail»\nRetry",
    "Cookie: «session=demo_tide;\r\n  refresh=demo_sail»\nRetry",
    "Cookie: «session=demo_tide;\n\trefresh-token=demo_sail»\nRetry",
    "Cookie:\n  «session=demo_tide; refresh=demo_sail»",
    "Cookie: «sid=demo_tide; Path=/private; Secure=another»",
    "curl -H 'Cookie: «sid=demo_tide»' localhost",
    '"Cookie:" «sid=demo_tide»',
    "**Cookie:** «sid=demo_tide; role=basic»",
    "X-Forwarded-Cookie: «sid=demo_tide; role=basic»",
    "No Cookie:",
  ])("are masked whole: %j", async (marked) => {
    const { input, masked } = example(marked);

    expect(await mask(input)).toBe(masked);
  });

  test("keep their own boundaries, even around a document", async () => {
    const previews = await maskSession(
      data({ credentials: { Cookie: 'token=a; prefs={"password":"demo_tide"}' } }),
      text("Request completed after transaction demo_tide"),
    );

    expect(previews).toEqual([
      '{"credentials":{"Cookie":"[REDACTED]"}}',
      "Request completed after transaction [REDACTED]",
    ]);
  });
});

describe("a response's cookies", () => {
  test("lose the cookie but keep its attributes, in a header, a field and a list", async () => {
    const cookie = `sid="demo_tide=="; ${attributes}`;
    const masked = `[REDACTED]; ${attributes}`;

    const previews = await maskSession(
      text(`HTTP/1.1 302 Found\r\nset-cookie: ${cookie}\r\nLocation: /dashboard`),
      data({ headers: { "Set-Cookie": [cookie, "sid=demo_sail; Secure"] } }),
      text(JSON.stringify({ name: "set-cookie", value: cookie })),
    );

    expect(previews).toEqual([
      `HTTP/1.1 302 Found\r\nset-cookie: ${masked}\r\nLocation: /dashboard`,
      JSON.stringify({ headers: { "Set-Cookie": [masked, "[REDACTED]; Secure"] } }),
      JSON.stringify({ name: "set-cookie", value: masked }),
    ]);
  });

  test.for([
    "«sid=»; pAtH=/; mAx-AgE=3600; Domain=example-1.test; expires=wed, 1 oct 2037 07:28:00 gmt",
    "«id=demo_tide»;SameSite=Lax;sameSite=strict;Priority=low;priority=Medium;;Secure",
    "«Path=/demo-session»; Secure",
    "«id=demo_tide»; Path=/admin; «Secure=another»; «extension=private»; HttpOnly",
  ])("lose whatever isn't a known attribute: %s", async (marked) => {
    const { input, masked } = example(marked);

    expect(await maskSession(text(`Set-Cookie: ${input}`), data({ "Set-Cookie": input }))).toEqual([
      `Set-Cookie: ${masked}`,
      JSON.stringify({ "Set-Cookie": masked }),
    ]);
  });

  test.for([
    'sid="start; Path=/private; tail"; Secure',
    "opaque; Path=/private",
    "sid=demo_tide; Secure; a",
    "sid=demo tide; Path=/",
  ])("are masked whole when the header is malformed: %s", async (cookie) => {
    expect(
      await maskSession(text(`Set-Cookie: ${cookie}`), data({ "Set-Cookie": cookie })),
    ).toEqual(["Set-Cookie: [REDACTED]", '{"Set-Cookie":"[REDACTED]"}']);
  });
});

test.for([
  "Cookie: a=demo_one; b=demo_two",
  'Cookie: a = "demo_one"; b="demo_two"',
  "Set-Cookie: a=demo_one; Path=/, b=demo_two; Path=/",
])("each value of %s is protected without its name", async (header) => {
  const previews = await maskSession(text(header), text("demo_one, then demo_two"));

  expect(previews[1]).toBe("[REDACTED], then [REDACTED]");
});

test.for<[string, unknown, string]>([
  ["cookies", "sid=demo_tide; theme=dusk", "[REDACTED]"],
  ["set_cookie", `sid=demo_tide; ${attributes}`, `[REDACTED]; ${attributes}`],
  ["setCookie", "sid=demo_tide; Secure", "[REDACTED]; Secure"],
  ["X-Forwarded-Cookie", "sid=demo_tide; role=basic", "[REDACTED]"],
])("a value in the %s field is protected without its name", async ([name, cookie, masked]) => {
  const previews = await maskSession(data({ [name]: cookie }), text("Then demo_tide"));

  expect(previews).toEqual([JSON.stringify({ [name]: masked }), "Then [REDACTED]"]);
});

test("a list of cookies doesn't mask copies of their attributes", async () => {
  const echo = "Open /admin at app.example.test";

  const previews = await maskSession(
    data({ cookies: ["sid=demo_tide; Path=/admin; Domain=app.example.test"] }),
    text(echo),
  );

  expect(previews).toEqual(['{"cookies":["[REDACTED]"]}', echo]);
});

test("a cookie's attributes and values under four characters don't mask other text", async () => {
  const echo = "yes, latency is High at /admin, so test";

  const previews = await maskSession(
    text("Set-Cookie: beta=yes; Path=/admin; Priority=High"),
    text("Set-Cookie: beta=test"),
    text(echo),
  );

  expect(previews[2]).toBe(echo.replace("test", "[REDACTED]"));
});
