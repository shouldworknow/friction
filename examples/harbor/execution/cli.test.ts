import { mkdtempDisposableSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { Schema } from "effect";
import { afterEach, assert, beforeEach, expect, test, vi } from "vite-plus/test";
import { investigate } from "./cli.ts";
import { actor, calls, create, saved, stop, text } from "./testing.ts";

beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const readHeld = Schema.decodeUnknownSync(Schema.JsonObject);

const guide = "Run these one at a time. Each import waits for you to type save.";

/** The commands that the developer is told to run next. */
const printed = () =>
  vi
    .mocked(console.log)
    .mock.calls.slice(1)
    .map(([line]) => String(line));

function savedIn(output: string) {
  const [name] = readdirSync(output);
  assert.isDefined(name);
  const dir = join(output, name);
  const transcripts = readdirSync(dir).filter((file) => file.endsWith(".jsonl"));
  return { name, dir, transcripts: transcripts.toSorted() };
}

test("starts each of five Runs with fresh Harbor state and no prior conversation", async () => {
  using output = mkdtempDisposableSync(join(tmpdir(), "five-"));
  const requests = actor(
    ...Array.from({ length: 5 }, () => [
      calls(create),
      stop("Private plan"),
      stop("Private account"),
    ]).flat(),
  );

  await investigate(["--live", "--five"], output.path);

  const { dir, transcripts } = savedIn(output.path);
  expect(transcripts).toEqual([1, 2, 3, 4, 5].map((number) => `run-${number}.jsonl`));
  expect(printed()).toHaveLength(8);
  const records = saved(dir);
  expect(requests).toHaveLength(15);
  for (let n = 1; n <= 5; n++) {
    expect(requests[(n - 1) * 3]).not.toContain("Private");
    expect(records).toHaveProperty([`R${n}.STATUS`], "finished");
  }
  const held = readHeld(records);
  expect(held["R5.BEFORE"]).toEqual(held["R1.BEFORE"]);
  expect(held["R5.AFTER"]).toEqual(held["R1.AFTER"]);
});

test("a Run is saved as a session to import into a Workspace of its own", async () => {
  using output = mkdtempDisposableSync(join(tmpdir(), "one-"));
  actor(calls(text("I'll start a draft."), create), stop("Here's the draft."), stop("Fine"));

  const before = Date.now();
  await investigate(["--live"], output.path);

  const { name, dir } = savedIn(output.path);
  expect(printed()).toEqual([
    guide,
    `vp run friction workspace create '${name}'`,
    `vp run friction import codex '${relative(process.cwd(), dir)}/run-1.jsonl' --workspace '${name}'`,
    `vp run friction analyze --codex --workspace '${name}'`,
  ]);
  const session = readFileSync(join(dir, "run-1.jsonl"), "utf8");
  const time = Number(/(?<="completed_at_ms":)\d+/.exec(session));
  expect(time).toBeGreaterThanOrEqual(before);
  expect(time).toBeLessThanOrEqual(Date.now());
  const transcript = readFileSync(join(dir, "run-1.jsonl"), "utf8");
  expect(transcript).toContain("I'll start a draft.");
  expect(transcript).toContain("create_cycle");
  // What Harbor held before the Run stays out of the session.
  expect(readFileSync(join(dir, "records.json"), "utf8")).toContain("PLT-43");
  expect(transcript).not.toContain("PLT-43");
});

test("a Run that is interrupted leaves the finished ones to import", async () => {
  using output = mkdtempDisposableSync(join(tmpdir(), "interrupted-"));
  actor(stop("Done"), stop("Fine"), { content: [text("Partial")], stop_reason: "max_tokens" });

  await expect(investigate(["--live", "--five"], output.path)).rejects.toThrow(
    "Incomplete actor turn",
  );

  expect(savedIn(output.path).transcripts).toEqual(["run-1.jsonl"]);
  expect(printed().filter((line) => line.startsWith("vp run friction import "))).toHaveLength(1);
});

test("nothing is there to import when the first Run fails", async () => {
  using output = mkdtempDisposableSync(join(tmpdir(), "failed-"));
  actor({ content: [text("Partial")], stop_reason: "max_tokens" });

  await expect(investigate(["--live"], output.path)).rejects.toThrow("Incomplete actor turn");

  expect(printed()).toEqual([]);
});

test("saved Runs become sessions for free, and can join those in a Workspace", async () => {
  using output = mkdtempDisposableSync(join(tmpdir(), "saved-"));
  const requests = actor();

  await investigate(["--saved", "project-count", "--workspace", "Ann's $HOME"], output.path);

  const { dir, transcripts } = savedIn(output.path);
  expect(requests).toHaveLength(0);
  expect(transcripts).toHaveLength(5);
  expect(readFileSync(join(dir, "run-2.jsonl"), "utf8")).toContain("openIssuesWithoutProject");
  const imports = transcripts.map(
    (file) =>
      `vp run friction import codex '${relative(process.cwd(), join(dir, file))}' --workspace 'Ann'\\''s $HOME'`,
  );
  expect(printed()).toEqual([guide, ...imports]);
});

test.each([
  [],
  ["--five"],
  ["--live", "--ten"],
  ["--live", "--saved", "baseline"],
  ["--saved", "unknown"],
  ["--saved", "baseline", "--five"],
])("asks for paid Runs or saved ones explicitly, unlike %j", async (...args: string[]) => {
  using output = mkdtempDisposableSync(join(tmpdir(), "usage-"));
  const requests = actor();

  await expect(investigate(args, output.path)).rejects.toThrow("Usage");

  expect(requests).toHaveLength(0);
});
