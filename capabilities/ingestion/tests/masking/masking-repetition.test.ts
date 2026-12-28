import { describe, expect, test } from "vite-plus/test";
import { finish, request } from "../../testing/codex-session.ts";
import { readRecords } from "../../testing/codex-records.ts";
import { mask, maskSession, text } from "../../testing/masking.ts";

// Each of these took far longer than the time a test gets while every repeat was read to the end
// of the text again.
describe("text that repeats itself doesn't hold up the server", () => {
  test.for([
    ["token=", 16_000],
    ["authorization=", 32_000],
    ["Cookie=", 24_000],
    ["cookie:", 24_000],
    ["cookie:\t;a=bbbb;", 32_000],
    ["set-cookie:a=b,", 40_000],
    ["authorization: a ", 40_000],
    ['\\"', 200_000],
    ['\\"[ ', 200_000],
    ['\\"token=a ', 200_000],
    ["password=*a ", 200_000],
    ["password=`a ", 200_000],
    ['"token=a', 80_000],
    ["token=**", 32_000],
    ["authorization: Bearer **", 60_000],
    ["authorization=\n\t", 45_000],
    ["--password *", 48_000],
    ['curl "', 80_000],
    ["curl:", 80_000],
    ["curl -u a:'.", 80_000],
    ['curl -u "::', 80_000],
    ['"curl","-u",', 80_000],
    [" -u'curl ", 80_000],
  ] as const)("such as %j", async ([repeated, length]) => {
    const preview = await mask(`${repeated.repeat(length / repeated.length)}\npassword=demo_tide`);

    expect(preview).not.toContain("demo_tide");
  });

  test.each(["curl -u", '"-u",'])("such as spaces after %s", async (option) => {
    const input = `${option}${" ".repeat(200_000)}`;

    expect(await mask(input)).toBe(input);
  });

  test("such as dots in a password", async () => {
    const preview = await mask(`curl -u svc:${".".repeat(80_000)}x`);

    expect(preview).toBe("curl -u [REDACTED]");
  });

  test("such as the start of a link to data", async () => {
    const input = "data:".repeat(40_000);

    expect(await readRecords(request("a", input), finish("a", "Done"))).toMatchObject([
      { text: input },
      { text: "Done" },
    ]);
  });
});

describe("a credential inside another one's value", () => {
  test("is protected without the names and values around it", async () => {
    const previews = await maskSession(
      text("Saw demo_one, demo_two and demo_three"),
      text("Authorization: Digest token=demo_one Authorization: Bearer demo_two"),
      text("Cookie: a=demo_three, Cookie: b=demo_four"),
    );

    expect(previews).toEqual([
      "Saw [REDACTED], [REDACTED] and [REDACTED]",
      "Authorization: [REDACTED]",
      "Cookie: [REDACTED]",
    ]);
  });

  test.for([
    `pwd="token=demo_one"demo_two.token=demo_three`,
    `"Cookie: a=demo_one; Cookie: b=" demo_two`,
    `password="a token=b.secret=["c"]demo_tide`,
  ])("doesn't uncover what follows a quote in the middle of it: %s", async (input) => {
    expect(await mask(input)).not.toContain("demo_");
  });

  test("can share its closing mark", async () => {
    const previews = await maskSession(
      text("Saw demo_two and demo_three"),
      text("token=*demo_one token=*demo_two token=*demo_three* now"),
    );

    expect(previews).toEqual(["Saw [REDACTED] and [REDACTED]", "token=*[REDACTED]* now"]);
  });

  test("that is a header's whole value is protected as one", async () => {
    const previews = await maskSession(
      text("Saw demo_tide"),
      text('Cookie: a=b Cookie: demo_tide["a"]'),
    );

    expect(previews[0]).toBe("Saw [REDACTED]");
  });

  test("keeps the values of a response's cookies that a request's header holds", async () => {
    const previews = await maskSession(
      text("Saw demo_tide"),
      text("Cookie: a=b, Set-Cookie: c=d; sid=demo_tide"),
    );

    expect(previews[0]).toBe("Saw [REDACTED]");
  });
});
