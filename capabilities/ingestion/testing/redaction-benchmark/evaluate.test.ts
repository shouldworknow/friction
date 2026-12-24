import { expect, test } from "vite-plus/test";
import { basic, quoted, wrapped, text, type Scenario } from "./cases.ts";
import { score, type Result } from "./evaluate.ts";

function noDetections(output: string): Result {
  return { output, detection: { possible: [], metadata: [] } };
}

test("counts a leaked continuation independently and keeps sensitive values out of the report", () => {
  const poor = score(wrapped, [
    noDetections("Request failed. Authorization: ***\n  DEMO_TAIL\nRetry after 30s"),
  ]);
  expect(poor.credentials).toEqual({ failed: 1, total: 2 });
  expect(poor.preservation).toEqual({ failed: 0, total: 2 });
  expect(poor.failures).toContain("unit 1, check 2: credentials");
  expect(JSON.stringify(poor)).not.toContain("DEMO_TAIL");
  const good = score(wrapped, [
    noDetections("Request failed. Authorization: ***\nRetry after 30s"),
  ]);
  expect(good.failures).toEqual([]);
});

test("preservation requires the right block and the same structure", () => {
  const results = basic.units.map((unit) => noDetections(unit.input));
  expect(score(basic, results).failures).toEqual([]);
  const moved = results.map(({ output }) =>
    noDetections(
      output
        .replace("Payment plan Basic", "temporary")
        .replace("Warning: quota exceeded", "Payment plan Basic")
        .replace("temporary", "Warning: quota exceeded"),
    ),
  );
  expect(score(basic, moved).preservation.failed).toBe(2);
  expect(score(basic, moved).structure.failed).toBe(1);
  expect(score(basic, [noDetections("{}"), noDetections("broken")]).structure.failed).toBe(2);
});

test("rejects an invalid embedded document even if the outer JSON is valid", () => {
  const answer = quoted.units.map((u) => noDetections(u.input.replace("FICTIONAL_PASS_9", "***")));
  expect(score(quoted, answer).failures).toEqual([]);
  const malformed = answer.map((r) => noDetections(r.output.replace(/}(?=\\)/, "")));
  expect(score(quoted, malformed).structure.failed).toBe(1);
});

const authentication = text("authentication=MOCK_VAL", { value: "MOCK_VAL", expect: "flag" });
const suspect: Scenario = {
  id: "suspect",
  family: "authentication",
  level: "session",
  units: [authentication, text("retry", { value: "retry", expect: "preserve" })],
};
const location = { at: "", start: 15, end: 23, reason: "authentication context" };
const detected = {
  output: "authentication=[REDACTED]",
  detection: { possible: [location], metadata: [location] },
};

test("counts all possible credential locations and checks metadata for every unit", () => {
  const correct = score(suspect, [detected, noDetections("retry")]);
  expect(correct.unnecessary).toEqual({ failed: 0, total: 1 });
  expect(correct.metadata).toEqual({ failed: 0, total: 2 });
  expect(correct.failures).toEqual([]);
});

test("matches each possible credential once and checks reasons and metadata across units", () => {
  const detection = {
    possible: [{ at: "", start: 0, end: 5, reason: "found MOCK_VAL" }],
    metadata: [],
  };
  const report = score(suspect, [
    { output: detected.output, detection: { possible: [], metadata: ["MOCK_VAL"] } },
    { output: "retry", detection },
  ]);
  expect(report.metadata).toEqual({ failed: 2, total: 2 });
  expect(report.missed).toEqual({ failed: 1, total: 1 });
  expect(report.unnecessary).toEqual({ failed: 1, total: 1 });
  expect(JSON.stringify(report)).not.toContain("MOCK_VAL");
  const duplicate = score(suspect, [
    {
      output: detected.output,
      detection: { possible: [location, location], metadata: [location] },
    },
    noDetections("retry"),
  ]);
  expect(duplicate.unnecessary).toEqual({ failed: 1, total: 2 });
});

test("requires exact numbers, unique labels and complete results", () => {
  const scenario: Scenario = {
    ...wrapped,
    units: [
      {
        kind: "data",
        input: '{"id":9007199254740993,"status":"ok"}',
        checks: [{ at: "/status", value: "ok", expect: "preserve" }],
      },
    ],
  };
  expect(
    score(scenario, [noDetections('{"id":9007199254740992,"status":"ok"}')]).structure.failed,
  ).toBe(1);
  expect(() => score(scenario, [])).toThrow("Missing");
  expect(() =>
    score({ ...wrapped, units: [text("xx", { value: "x", expect: "redact" })] }, [
      noDetections(""),
    ]),
  ).toThrow("one occurrence");
});

test("scores each repeated value where it occurs and detects copies in unrelated output", () => {
  const secret = text("DEMO_REPEATED", { value: "DEMO_REPEATED", expect: "redact" });
  const scenario = {
    ...wrapped,
    units: [secret, secret, text("ok", { value: "ok", expect: "preserve" })],
  };
  const result = score(scenario, [
    noDetections("***"),
    noDetections(secret.input),
    noDetections("ok"),
  ]);
  expect(result.credentials).toEqual({ failed: 1, total: 2 });
  expect(result.failures).toEqual(["unit 2, check 1: credentials"]);
  const moved = score(scenario, [
    noDetections("***"),
    noDetections("***"),
    noDetections("ok " + secret.input),
  ]);
  expect(moved.relocated.failed).toBe(1);
});

test("preserves complete field values at their original decoded paths", () => {
  const moved = quoted.units.map((u) =>
    noDetections(u.input.replace("later", "").replace("FICTIONAL_PASS_9", "later")),
  );
  expect(score(quoted, moved).preservation.failed).toBe(1);
  const corrupted = basic.units.map((u) => noDetections(u.input.replace("Basic", "Basic***")));
  expect(score(basic, corrupted).preservation.failed).toBe(2);
});

test("a possible credential must be masked even when detection is accurate", () => {
  const exposed = { ...detected, output: authentication.input };
  const leak = score(suspect, [exposed, noDetections("retry")]);
  expect(leak.credentials.failed).toBe(1);
  const moved = score(suspect, [detected, noDetections("retry MOCK_VAL")]);
  expect(moved.relocated.failed).toBe(1);
});
