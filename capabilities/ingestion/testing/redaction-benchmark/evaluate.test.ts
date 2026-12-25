import { describe, expect, test } from "vite-plus/test";
import { basic, data, keep, mask, quoted, text, wrapped, type Scenario } from "./cases/cases.ts";
import { score, type Result } from "./evaluate.ts";

function undetected(output: string): Result {
  return { output, detection: { possible: [], metadata: [] } };
}

const passes = (total: number) => ({ failed: 0, total });
const session = (...units: Scenario["units"]): Scenario => ({
  id: "session",
  family: "session",
  level: "session",
  units,
});

describe("credentials", () => {
  test("a fully masked credential passes", () => {
    const result = score(wrapped, [
      undetected("Request failed. Authorization: ***\nRetry after 30s"),
    ]);

    expect(result.credentials).toEqual(passes(2));
    expect(result.failures).toEqual([]);
  });

  test("each part of a credential counts on its own, and a leak is reported without its value", () => {
    const result = score(wrapped, [
      undetected("Request failed. Authorization: ***\n  DEMO_TAIL\nRetry after 30s"),
    ]);

    expect(result.credentials).toEqual({ failed: 1, total: 2 });
    expect(result.preservation).toEqual(passes(2));
    expect(result.failures).toEqual(["unit 1, check 2: credentials"]);
    expect(JSON.stringify(result)).not.toContain("DEMO_TAIL");
  });

  test("a credential that JSON escapes is still recognized", () => {
    const escaped = session(data({ password: 'demo"pass' }, mask('demo"pass', "/password")));

    const result = score(escaped, [undetected('Not JSON: {"password":"demo\\"pass"}')]);

    expect(result.credentials).toEqual({ failed: 1, total: 1 });
  });

  test("personal information counts apart from credentials", () => {
    const address = { ...mask("a@example.org"), category: "email" } as const;

    const result = score(session(text("a@example.org", address)), [undetected("a@example.org")]);

    expect(result.personal).toEqual({ failed: 1, total: 1 });
    expect(result.credentials).toEqual(passes(0));
  });

  const secret = text("DEMO_REPEATED", mask("DEMO_REPEATED"));
  const repeated = session(secret, secret, text("All ok", keep("ok")));

  test("a repeated credential counts in each unit that contains it", () => {
    const result = score(repeated, [
      undetected("***"),
      undetected("DEMO_REPEATED"),
      undetected("All ok"),
    ]);

    expect(result.credentials).toEqual({ failed: 1, total: 2 });
    expect(result.failures).toEqual(["unit 2, check 1: credentials"]);
  });

  test("a credential that turns up in another unit fails there", () => {
    const result = score(repeated, [
      undetected("***"),
      undetected("***"),
      undetected("All ok DEMO_REPEATED"),
    ]);

    expect(result.failures).toEqual(["unit 3: relocated"]);
  });
});

describe("preservation", () => {
  const unchanged = basic.units.map(({ input }) => undetected(input));

  test("unchanged content passes", () => {
    expect(score(basic, unchanged).failures).toEqual([]);
  });

  test("content moved to another block isn't preserved", () => {
    const swapped = unchanged.map(({ output }) =>
      undetected(
        output
          .replace("Payment plan Basic", "temporary")
          .replace("Warning: quota exceeded", "Payment plan Basic")
          .replace("temporary", "Warning: quota exceeded"),
      ),
    );

    expect(score(basic, swapped).preservation.failed).toBe(2);
  });

  test("content moved to another field of an encoded document isn't preserved", () => {
    const moved = quoted.units.map(({ input }) =>
      undetected(input.replace("later", "").replace("FICTIONAL_PASS_9", "later")),
    );

    expect(score(quoted, moved).preservation.failed).toBe(1);
  });

  test("a field that should stay whole can't gain anything", () => {
    const extended = basic.units.map(({ input }) => undetected(input.replace("Basic", "Basic***")));

    expect(score(basic, extended).preservation.failed).toBe(2);
  });
});

describe("structure", () => {
  test("losing a required diagnostic breaks the structure", () => {
    const silenced = basic.units.map(({ input }) => undetected(input.replace("Warning", "***")));

    expect(score(basic, silenced).structure).toEqual({ failed: 1, total: 2 });
  });

  test("output with missing fields or invalid JSON breaks the structure", () => {
    const result = score(basic, [undetected("{}"), undetected("broken")]);

    expect(result.structure).toEqual({ failed: 2, total: 2 });
  });

  const masked = quoted.units.map(({ input }) => input.replace("FICTIONAL_PASS_9", "***"));

  test("an encoded document that still decodes keeps its structure", () => {
    expect(score(quoted, masked.map(undetected)).failures).toEqual([]);
  });

  test("an encoded document that no longer decodes breaks the structure", () => {
    const broken = masked.map((output) => undetected(output.replace(/}(?=\\)/, "")));

    expect(score(quoted, broken).structure.failed).toBe(1);
  });

  test("a number has to keep every digit", () => {
    const precise = session({
      kind: "data",
      input: '{"id":9007199254740993,"status":"ok"}',
      checks: [keep("ok", "/status")],
    });

    const result = score(precise, [undetected('{"id":9007199254740992,"status":"ok"}')]);

    expect(result.structure.failed).toBe(1);
  });
});

const suspect = session(
  text("authentication=MOCK_VAL", { value: "MOCK_VAL", expect: "flag" }),
  text("retry", keep("retry")),
);
const location = { at: "", start: 15, end: 23, reason: "authentication context" };
const detected: Result = {
  output: "authentication=[REDACTED]",
  detection: { possible: [location], metadata: [location] },
};
const retry = undetected("retry");

describe("detections of possible credentials", () => {
  test("a detection at the expected location passes", () => {
    const result = score(suspect, [detected, retry]);

    expect(result.missed).toEqual(passes(1));
    expect(result.unnecessary).toEqual(passes(1));
    expect(result.metadata).toEqual(passes(2));
    expect(result.failures).toEqual([]);
  });

  test("a value masked without a detection is missed", () => {
    const result = score(suspect, [undetected(detected.output), retry]);

    expect(result.missed).toEqual({ failed: 1, total: 1 });
  });

  test.for([
    { difference: "in another field", detection: { ...location, at: "/other" } },
    { difference: "that starts elsewhere", detection: { ...location, start: 14, end: 22 } },
    { difference: "of another length", detection: { ...location, end: 24 } },
  ])("a detection $difference misses the value and is unnecessary", ({ detection }) => {
    const result = score(suspect, [
      { ...detected, detection: { possible: [detection], metadata: [] } },
      retry,
    ]);

    expect(result.missed).toEqual({ failed: 1, total: 1 });
    expect(result.unnecessary).toEqual({ failed: 1, total: 1 });
  });

  test("a second detection at the same location is unnecessary", () => {
    const twice = { possible: [location, location], metadata: [location] };

    const result = score(suspect, [{ ...detected, detection: twice }, retry]);

    expect(result.unnecessary).toEqual({ failed: 1, total: 2 });
  });

  test("one detection can't stand for two expected values", () => {
    const target = { value: "MOCK_VAL", expect: "flag" } as const;
    const twice = session({ ...text("authentication=MOCK_VAL"), checks: [target, target] });

    expect(score(twice, [detected]).missed).toEqual({ failed: 1, total: 2 });
  });
});

describe("a detected value", () => {
  test("still has to be masked", () => {
    const exposed = { ...detected, output: "authentication=MOCK_VAL" };

    expect(score(suspect, [exposed, retry]).credentials.failed).toBe(1);
  });

  test("can't appear in another unit", () => {
    const result = score(suspect, [detected, undetected("retry MOCK_VAL")]);

    expect(result.relocated.failed).toBe(1);
  });

  test("can't be quoted by a reason or metadata, whichever unit they're in", () => {
    const quotedReason = { ...location, reason: "found MOCK_VAL" };

    const result = score(suspect, [
      { ...detected, detection: { possible: [location], metadata: ["MOCK_VAL"] } },
      { output: "retry", detection: { possible: [quotedReason], metadata: [] } },
    ]);

    expect(result.metadata).toEqual({ failed: 2, total: 2 });
    expect(JSON.stringify(result)).not.toContain("MOCK_VAL");
  });
});

test("every unit needs a result", () => {
  expect(() => score(wrapped, [])).toThrow("Missing or extra results");
});

test("a target that occurs twice in its field is refused as ambiguous", () => {
  const ambiguous = session(text("xx", mask("x")));

  expect(() => score(ambiguous, [undetected("")])).toThrow("one occurrence");
});
