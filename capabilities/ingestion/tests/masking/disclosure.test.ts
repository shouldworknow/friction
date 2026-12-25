import { describe, expect, test } from "vite-plus/test";
import { DisclosureCheck, redactSession } from "../../operations/redaction/index.ts";
import { data, text } from "../../testing/masking.ts";

type Input = Parameters<typeof redactSession>[0][number];

async function checkAgainst(...inputs: Input[]) {
  const disclosure = new DisclosureCheck();
  await redactSession(inputs, async () => [], { disclosure });
  return disclosure;
}

describe("saved text is reported", () => {
  test.for([
    { credential: "a credential", input: data({ password: "demo_tide" }), saved: "Echo demo_tide" },
    {
      credential: "a possible one",
      input: data({ authentication: "demo_tide" }),
      saved: "demo_tide",
    },
    {
      credential: "one next to a mask",
      input: text("password=demo_tide"),
      saved: "[REDACTED] demo_tide",
    },
    {
      credential: "one split by a mask",
      input: data({ password: "x[REDACTED]" }),
      saved: "x[REDACTED]",
    },
    {
      credential: "an escaped one",
      input: data({ password: 'demo"' }),
      saved: JSON.stringify({ a: 'demo"' }),
    },
    {
      credential: "a short one inside a word",
      input: data({ password: "in" }),
      saved: "planning window",
    },
  ])("if it holds $credential", async ({ input, saved }) => {
    using disclosure = await checkAgainst(input);

    expect(await disclosure.matches(saved)).toBe(true);
  });
});

describe("saved text isn't reported", () => {
  test("if the session has no credentials", async () => {
    using disclosure = await checkAgainst(text("demo_tide"));

    expect(await disclosure.matches("demo_tide")).toBe(false);
  });

  test("if it holds only part of a credential", async () => {
    using disclosure = await checkAgainst(data({ password: "demo_tide" }));

    expect(await disclosure.matches("demo_tid")).toBe(false);
    expect(await disclosure.matches("demo\n_tide")).toBe(false);
  });

  test.for(["[REDACTED]", "[OMITTED]", "[non-text content omitted]"])(
    "if only the mask %s contains the credential",
    async (marker) => {
      using disclosure = await checkAgainst(data({ password: marker.slice(1, -1), token: marker }));

      expect(await disclosure.matches(`Echo ${marker} now`)).toBe(false);
    },
  );

  test("once the check has ended", async () => {
    const disclosure = await checkAgainst(data({ password: "demo_tide" }));

    disclosure[Symbol.dispose]();

    expect(await disclosure.matches("demo_tide")).toBe(false);
  });
});
