import { beforeAll, expect, test } from "vite-plus/test";
import { scanSessions } from "./scan.ts";

const password = "DEMO_Light24SAMPLE";
const response = JSON.stringify({
  content: [],
  structuredContent: { "a/b~": `https://dev-user:${password}@demo.invalid/resource` },
});

let scan: Awaited<ReturnType<typeof scanSessions>>;

// Start the scanner once for all of the tests.
beforeAll(async () => {
  scan = await scanSessions([
    [
      { kind: "result", input: response },
      { kind: "text", input: `Copied ${password}` },
    ],
    [{ kind: "text", input: `Copied ${password}` }],
    [
      { kind: "data", input: '{"authentication":"food","note":"food","food1":1,"food2":2}' },
      { kind: "text", input: "join code: ABCfood1" },
    ],
  ]);
}, 90_000);

test("a scan names the versions of the masking rules and the scanner", () => {
  expect(scan.version).toMatch(/^Friction v\d+ \/ Kingfisher \d+\.\d+\.\d+$/);
});

test("each session is masked on its own", () => {
  const outputs = scan.results.map((units) => units.map(({ output }) => output));

  expect(outputs).toEqual([
    [response.replace(`dev-user:${password}`, "[REDACTED]"), "Copied [REDACTED]"],
    [`Copied ${password}`],
    [
      '{"authentication":"[REDACTED]","note":"[REDACTED]","[REDACTED]1":1,"[REDACTED]2":2}',
      "join code: [REDACTED]",
    ],
  ]);
});

test("a credential is located by its escaped path, without quoting it", () => {
  expect(scan.results[0]?.[0]?.detection).toEqual({
    possible: [],
    metadata: [
      {
        at: "/structuredContent/a~1b~0",
        start: 8,
        end: 35,
        category: "credential",
        reason: "Credential in context",
      },
    ],
  });
});

test("every field and key that holds a possible credential is a location of its own", () => {
  const possible = scan.results[2]?.[0]?.detection.possible;

  expect(possible?.map(({ at, start, end }) => ({ at, start, end }))).toEqual([
    { at: "/authentication", start: 0, end: 4 },
    { at: "/note", start: 0, end: 4 },
    { at: "", start: 0, end: 4 },
    { at: "", start: 0, end: 4 },
  ]);
});

test("a mask with two reasons is one location", () => {
  const detection = scan.results[2]?.[1]?.detection;

  expect(detection?.metadata).toHaveLength(2);
  expect(detection?.possible).toHaveLength(1);
});
