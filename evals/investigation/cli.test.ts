import {
  existsSync,
  mkdirSync,
  mkdtempDisposableSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Schema } from "effect";
import { afterEach, beforeAll, describe, expect, test, vi } from "vite-plus/test";
import { plan, runLive } from "./cli.ts";
import { prepare } from "./review/review.ts";
import { readCase, readResult } from "./results.ts";

test("a run makes no model calls unless asked to", () => {
  expect(plan([]).repeats).toBe(0);
});

test("a run covers all eleven cases by default", () => {
  expect(plan(["--live", "3"])).toMatchObject({ repeats: 3, selection: { length: 11 } });
});

test("a run can cover a single case", () => {
  const { selection } = plan(["--live", "1", "--case", "later-correction"]);

  expect(selection.map(({ id }) => id)).toEqual(["later-correction"]);
});

test("Codex investigates unless Claude is selected", () => {
  expect(plan([]).investigator.command).toBe("codex");
  expect(plan(["--investigator", "claude"]).investigator.command).toBe("claude");
});

test("each trial has two minutes unless the run sets another limit", () => {
  expect(plan([]).limitMs).toBe(120_000);
  expect(plan(["--limit", "300"]).limitMs).toBe(300_000);
});

test.each([
  { problem: "more than three repetitions", args: ["--live", "4"] },
  { problem: "a number that only starts with a valid digit", args: ["--live", "12"] },
  { problem: "a number that only ends with a valid digit", args: ["--live", "03"] },
  { problem: "an unknown case", args: ["--live", "1", "--case", "unknown"] },
  { problem: "no number of repetitions", args: ["--live"] },
  { problem: "an unknown investigator", args: ["--investigator", "unknown"] },
  { problem: "no time to answer", args: ["--limit", "0"] },
  { problem: "a fraction of a second", args: ["--limit", "1.5"] },
  { problem: "a limit that isn't a number", args: ["--limit", "soon"] },
  { problem: "an extra argument", args: ["--live", "3", "extra"] },
])("a run with $problem is rejected", ({ args }) => {
  expect(() => plan(args)).toThrow(Error);
});

type Command = "codex" | "claude";
type Output = Record<"lookup" | "search" | "answer", object[]>;

const codexItem = (item: object) => ({ type: "item.completed", item });
const claudeUse = (name: string, input: object) => ({
  type: "assistant",
  message: { content: [{ type: "tool_use", id: "a", name, input }] },
});
const claudeResult = {
  type: "user",
  message: { content: [{ type: "tool_result", tool_use_id: "a", content: "private" }] },
};

const outputs: Record<Command, Output> = {
  codex: {
    lookup: [
      codexItem({
        type: "mcp_tool_call",
        server: "friction",
        tool: "read_records",
        arguments: {},
        status: "completed",
        result: "private",
      }),
    ],
    search: [codexItem({ type: "command_execution", command: "rg blocked", status: "completed" })],
    answer: [
      codexItem({ type: "agent_message", text: "One lookup." }),
      { type: "turn.completed", usage: { input_tokens: 11, output_tokens: 5 } },
    ],
  },
  claude: {
    lookup: [claudeUse("mcp__friction__read_records", {}), claudeResult],
    search: [claudeUse("Bash", { command: "rg blocked" }), claudeResult],
    answer: [
      {
        type: "result",
        subtype: "success",
        is_error: false,
        result: "One lookup.",
        usage: {
          input_tokens: 1,
          cache_creation_input_tokens: 4,
          cache_read_input_tokens: 6,
          output_tokens: 5,
        },
      },
    ],
  },
};

// The analyst of the analyze condition runs in the local server, with the Records in a file. It
// cites the first Record it was given.
const citing = `"$(/bin/grep -o -m 1 'src_[A-Za-z0-9_-]*\\.R1' records.json)"`;
const finding = `{"findings":[{"title":"One Finding","summary":"One sentence.","whatHappened":[{"statement":"One Claim.","evidence":["%s"]}],"exceptions":[],"whyItMatters":"It costs time.","whatMightHelp":null}]}`;
const analysts: Record<Command, string> = {
  codex: `printf '${finding}' ${citing} > analysis.json\n  echo '{"type":"turn.completed"}'`,
  claude: `printf '{"type":"result","subtype":"success","is_error":false,"structured_output":${finding}}\\n' ${citing}`,
};

// Friction refuses a Codex analyst that doesn't report a version it can confine.
const versions: Record<Command, string> = { codex: "codex-cli 0.180.0", claude: "test" };

const echo = (events: object[]) =>
  events.map((event) => `echo '${JSON.stringify(event)}'`).join("\n");

function installFake(root: string, command: Command, { whenFiles = ":", answer = "" } = {}) {
  const { lookup, search, answer: finalAnswer } = outputs[command];
  const script = `#!/bin/sh
if [ "$1" = "--version" ]; then echo "${versions[command]}"; exit 0; fi
if [ -e records.json ]; then
  /bin/cat > "${root}/analyst-prompt"
  ${analysts[command]}
  exit 0
fi
/bin/cat >/dev/null
if [ -n "$FRICTION_EVAL_TOKEN" ]; then
  test -z "$(/bin/ls -A)" || exit 1
  ${echo(lookup)}
elif [ -n "$(/bin/ls -A)" ]; then
  ${whenFiles}
  ${echo(search)}
fi
${answer || echo(finalAnswer)}
`;
  writeFileSync(join(root, command), script, { mode: 0o700 });
  vi.stubEnv("PATH", root);
}

async function reviewLiveRun(command: Command, caseId: string) {
  const root = mkdtempDisposableSync(join(tmpdir(), "evaluation-"));
  const sourceFiles = join(root.path, "files");
  mkdirSync(sourceFiles);
  installFake(root.path, command, { whenFiles: `/bin/cp * "${sourceFiles}"` });
  const live = plan(["--case", caseId, "--live", "1", "--investigator", command]);
  const dir = await runLive(live, root.path);
  vi.unstubAllEnvs();
  const key = prepare(dir, caseId);
  return { root: root.path, dir, sourceFiles, key, remove: () => root.remove() };
}

const BlindPacket = Schema.Struct({ answers: Schema.Record(Schema.String, Schema.String) });
const blindAnswers = (dir: string, caseId: string) =>
  Schema.decodeUnknownSync(BlindPacket)(readResult(dir, `${caseId}-blind`)).answers;

describe.each(["codex", "claude"] as const)("a live %s run", (command) => {
  const caseId = "hidden-counterexample";
  let run: Awaited<ReturnType<typeof reviewLiveRun>>;

  beforeAll(async () => {
    run = await reviewLiveRun(command, caseId);

    return run.remove;
  }, 90_000);

  const measured = (measure: "tools" | "reads" | "input_tokens" | "output_tokens") =>
    Object.fromEntries(run.key.map((entry) => [entry.condition, entry[measure]]));

  test("gives the files condition one file per Source with the saved Records", () => {
    const files = readdirSync(run.sourceFiles);
    const lines = files.flatMap((file) =>
      readFileSync(join(run.sourceFiles, file), "utf8").trim().split("\n"),
    );

    expect(files).toHaveLength(5);
    const { records } = readCase(run.dir, caseId);
    expect(lines).toHaveLength(records.length);
    expect(lines.map((line): unknown => JSON.parse(line))).toEqual(
      expect.arrayContaining([...records]),
    );
  });

  test("records which investigator ran", () => {
    expect(readResult(run.dir, "manifest")).toMatchObject({ investigator: command });
  });

  test("counts each condition's tool calls", () => {
    expect(measured("tools")).toEqual({ transcript: 0, files: 1, mcp: 1, skill: 1 });
  });

  test("counts only Friction lookups as reads", () => {
    expect(measured("reads")).toEqual({ transcript: 0, files: 0, mcp: 1, skill: 1 });
  });

  test("keeps each condition's token usage", () => {
    expect(measured("input_tokens")).toEqual({ transcript: 11, files: 11, mcp: 11, skill: 11 });
    expect(measured("output_tokens")).toEqual({ transcript: 5, files: 5, mcp: 5, skill: 5 });
  });

  test("asks for an Analysis of the case, with the investigator's product as the analyst", () => {
    const { question, records } = readCase(run.dir, caseId);

    expect(readFileSync(join(run.root, "analyst-prompt"), "utf8")).toContain(question);
    expect(readResult(run.dir, `${caseId}-1-analyze`)).toMatchObject({
      sent: { analyst: command, question },
      examined: { sources: 5, records: records.length },
    });
  });

  test("puts the answers in the blind packet", () => {
    const [analysis, ...lookups] = Object.values(blindAnswers(run.dir, caseId)).toSorted();

    expect(Object.keys(blindAnswers(run.dir, caseId))).toEqual(["1A", "1B", "1C", "1D", "1E"]);
    expect(analysis).toMatch(
      /^1\. One Finding\nOne sentence\.\nOne Claim\.\nRecords: src_[\w-]+\.R1\nWhy it matters \(interpretation\): It costs time\.$/,
    );
    expect(lookups).toEqual(["One lookup.", "One lookup.", "One lookup.", "One lookup."]);
  });

  test("saves the key for the report", () => {
    expect(readResult(run.dir, `${caseId}-key`)).toMatchObject({ key: run.key });
  });

  test("leaves what a lookup returned out of the saved trial", () => {
    expect(JSON.stringify(readResult(run.dir, `${caseId}-1-skill`))).not.toContain("private");
  });

  test("never overwrites a prepared packet", () => {
    expect(() => prepare(run.dir, caseId)).toThrow(/EEXIST/);
  });
});

describe("a live run with a trial that reaches the limit", () => {
  const caseId = "nothing-interesting";
  const root = mkdtempDisposableSync(join(tmpdir(), "evaluation-"));
  let dir: string;

  beforeAll(async () => {
    installFake(root.path, "codex", { whenFiles: "exec /bin/sleep 30" });
    dir = await runLive(plan(["--case", caseId, "--live", "1", "--limit", "5"]), root.path);
    vi.unstubAllEnvs();
    prepare(dir, caseId);

    return () => root.remove();
  }, 90_000);

  test("records the limit", () => {
    expect(readResult(dir, "manifest")).toMatchObject({ limitSeconds: 5 });
  });

  test("saves the timeout as that trial's result", () => {
    expect(readResult(dir, `${caseId}-1-files`)).toMatchObject({
      condition: "files",
      timedOut: true,
    });
  });

  test("lists the timeout for the report", () => {
    expect(readResult(dir, `${caseId}-key`)).toMatchObject({
      key: { length: 4 },
      timeouts: [{ group: 1, condition: "files" }],
    });
  });
});

test("a live run saves a population's checklist for the review", async () => {
  using root = mkdtempDisposableSync(join(tmpdir(), "evaluation-"));
  installFake(root.path, "codex");

  const dir = await runLive(plan(["--case", "count-across-sessions", "--live", "1"]), root.path);
  vi.unstubAllEnvs();

  expect(readCase(dir, "count-across-sessions")).toMatchObject({
    checklist: { sources: [{ label: "one-call route", sourceIds: { length: 11 } }] },
  });
}, 90_000);

test("each trial has its own temporary directory, which is removed afterwards", async () => {
  using root = mkdtempDisposableSync(join(tmpdir(), "evaluation-"));
  const recordDirectory = `echo "$TMPDIR" > "${root.path}/tmp-$$"`;
  installFake(root.path, "codex", { answer: `${recordDirectory}\n${echo(outputs.codex.answer)}` });

  await runLive(plan(["--case", "nothing-interesting", "--live", "2"]), root.path);
  vi.unstubAllEnvs();

  const directories = readdirSync(root.path)
    .filter((name) => name.startsWith("tmp-"))
    .map((name) => readFileSync(join(root.path, name), "utf8").trim());
  expect(new Set(directories).size).toBe(8);
  expect(directories.filter((directory) => existsSync(directory))).toEqual([]);
}, 90_000);

describe("a live run that goes wrong", () => {
  const live = plan(["--case", "nothing-interesting", "--live", "2"]);

  afterEach(() => vi.unstubAllEnvs());

  test("keeps the completed answers and stops before the next repetition", async () => {
    using root = mkdtempDisposableSync(join(tmpdir(), "evaluation-"));
    installFake(root.path, "codex", { whenFiles: "exit 1" });

    await expect(runLive(live, root.path)).rejects.toThrow(
      "nothing-interesting trial 1 failed for files. Completed answers are preserved.",
    );
    expect(savedResults(root.path)).toEqual([
      "manifest.json",
      "nothing-interesting-1-analyze.json",
      "nothing-interesting-1-mcp.json",
      "nothing-interesting-1-skill.json",
      "nothing-interesting-1-transcript.json",
      "nothing-interesting.json",
    ]);
  }, 90_000);

  test("saves no answer that contains the credential", async () => {
    using root = mkdtempDisposableSync(join(tmpdir(), "evaluation-"));
    const { answer } = outputs.codex;
    const leak = echo(answer).replace("One lookup.", `'"$FRICTION_EVAL_TOKEN"'`);
    installFake(root.path, "codex", { answer: leak });

    await expect(runLive(live, root.path)).rejects.toThrow("Unexpected credential in output.");
    expect(savedResults(root.path)).not.toContain("nothing-interesting-1-mcp.json");
  }, 90_000);
});

function savedResults(root: string) {
  const [run = ""] = readdirSync(root).filter((name) => name.startsWith("run-"));
  return readdirSync(join(root, run)).toSorted();
}
