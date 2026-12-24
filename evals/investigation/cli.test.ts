import {
  mkdirSync,
  mkdtempDisposableSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeAll, describe, expect, test, vi } from "vite-plus/test";
import { plan, runLive } from "./cli.ts";
import { prepare } from "./review.ts";
import { readCase, readResult } from "./results.ts";

test("a run makes no model calls unless asked to", () => {
  expect(plan([]).repeats).toBe(0);
});

test("a run covers all eight cases by default", () => {
  expect(plan(["--live", "3"])).toMatchObject({ repeats: 3, selection: { length: 8 } });
});

test("a run can cover a single case", () => {
  const { selection } = plan(["--live", "1", "--case", "later-correction"]);

  expect(selection.map(({ id }) => id)).toEqual(["later-correction"]);
});

test.each([
  { problem: "more than three repetitions", args: ["--live", "4"] },
  { problem: "a number that only starts with a valid digit", args: ["--live", "12"] },
  { problem: "a number that only ends with a valid digit", args: ["--live", "03"] },
  { problem: "an unknown case", args: ["--live", "1", "--case", "unknown"] },
  { problem: "no number of repetitions", args: ["--live"] },
  { problem: "an extra argument", args: ["--live", "3", "extra"] },
])("a run with $problem is rejected", ({ args }) => {
  expect(() => plan(args)).toThrow(Error);
});

const finalMessage = (text: string) =>
  `echo '{"type":"item.completed","item":{"type":"agent_message","text":"${text}"}}'`;

function installFakeCodex(
  root: string,
  { files = "", mcp = "", answer = finalMessage("One lookup.") },
) {
  const script = `#!/bin/sh
if [ "$1" = "--version" ]; then echo test; exit 0; fi
/bin/cat >/dev/null
if [ -n "$FRICTION_EVAL_TOKEN" ]; then
  test -z "$(/bin/ls -A)" || exit 1
  ${mcp || ":"}
elif [ -n "$(/bin/ls -A)" ]; then
  ${files || ":"}
fi
${answer}
echo '{"type":"turn.completed","usage":{"input_tokens":11,"output_tokens":5}}'
`;
  writeFileSync(join(root, "codex"), script, { mode: 0o700 });
  vi.stubEnv("PATH", root);
}

const shellCall = `echo '{"type":"item.completed","item":{"type":"command_execution","command":"rg blocked","status":"completed"}}'`;
const lookup = `echo '{"type":"item.completed","item":{"type":"mcp_tool_call","server":"friction","tool":"read_records","arguments":{},"status":"completed","result":"private"}}'`;

describe("a live run", () => {
  const caseId = "hidden-counterexample";
  const { selection, repeats } = plan(["--case", caseId, "--live", "1"]);
  let sourceFiles: string;
  let dir: string;
  let key: ReturnType<typeof prepare>;

  beforeAll(async () => {
    const root = mkdtempDisposableSync(join(tmpdir(), "evaluation-"));
    sourceFiles = join(root.path, "files");
    mkdirSync(sourceFiles);
    installFakeCodex(root.path, { files: `/bin/cp * "${sourceFiles}"; ${shellCall}`, mcp: lookup });
    dir = await runLive(selection, repeats, root.path);
    vi.unstubAllEnvs();
    key = prepare(dir, caseId);

    return () => root[Symbol.dispose]();
  }, 90_000);

  const measured = (measure: "tools" | "reads" | "output_tokens") =>
    Object.fromEntries(key.map((entry) => [entry.condition, entry[measure]]));

  test("gives the files condition one file per Source with the saved Records", () => {
    const files = readdirSync(sourceFiles);
    const lines = files.flatMap((file) =>
      readFileSync(join(sourceFiles, file), "utf8").trim().split("\n"),
    );

    expect(files).toHaveLength(5);
    const { records } = readCase(dir, caseId);
    expect(lines).toHaveLength(records.length);
    expect(lines.map((line): unknown => JSON.parse(line))).toEqual(
      expect.arrayContaining([...records]),
    );
  });

  test("counts each condition's tool calls", () => {
    expect(measured("tools")).toEqual({ transcript: 0, files: 1, mcp: 1, skill: 1 });
  });

  test("counts only Friction lookups as reads", () => {
    expect(measured("reads")).toEqual({ transcript: 0, files: 0, mcp: 1, skill: 1 });
  });

  test("keeps each condition's token usage", () => {
    expect(measured("output_tokens")).toEqual({ transcript: 5, files: 5, mcp: 5, skill: 5 });
  });

  test("puts the answers in the blind packet", () => {
    expect(readResult(dir, `${caseId}-blind`)).toMatchObject({
      answers: {
        "1A": "One lookup.",
        "1B": "One lookup.",
        "1C": "One lookup.",
        "1D": "One lookup.",
      },
    });
  });

  test("saves the key for the report", () => {
    expect(readResult(dir, `${caseId}-key`)).toMatchObject({ key });
  });

  test("leaves what a lookup returned out of the saved trial", () => {
    expect(JSON.stringify(readResult(dir, `${caseId}-1-skill`))).not.toContain("private");
  });

  test("never overwrites a prepared packet", () => {
    expect(() => prepare(dir, caseId)).toThrow(/EEXIST/);
  });
});

describe("a live run that goes wrong", () => {
  const { selection } = plan(["--case", "nothing-interesting"]);

  afterEach(() => vi.unstubAllEnvs());

  test("keeps the completed answers and stops before the next repetition", async () => {
    using root = mkdtempDisposableSync(join(tmpdir(), "evaluation-"));
    installFakeCodex(root.path, { files: "exit 1" });

    await expect(runLive(selection, 2, root.path)).rejects.toThrow(
      "nothing-interesting trial 1 failed for files. Completed answers are preserved.",
    );
    expect(savedResults(root.path)).toEqual([
      "manifest.json",
      "nothing-interesting-1-mcp.json",
      "nothing-interesting-1-skill.json",
      "nothing-interesting-1-transcript.json",
      "nothing-interesting.json",
    ]);
  }, 90_000);

  test("saves no answer that contains the credential", async () => {
    using root = mkdtempDisposableSync(join(tmpdir(), "evaluation-"));
    installFakeCodex(root.path, { answer: finalMessage(`Token '"$FRICTION_EVAL_TOKEN"'`) });

    await expect(runLive(selection, 1, root.path)).rejects.toThrow(
      "Unexpected credential in output.",
    );
    expect(savedResults(root.path)).not.toContain("nothing-interesting-1-mcp.json");
  }, 90_000);
});

function savedResults(root: string) {
  const [run = ""] = readdirSync(root).filter((name) => name.startsWith("run-"));
  return readdirSync(join(root, run)).toSorted();
}
