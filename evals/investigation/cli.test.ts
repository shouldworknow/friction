import {
  existsSync,
  mkdtempDisposableSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { expect, test, vi, afterEach } from "vite-plus/test";
import { Schema } from "effect";
import { prepare } from "./review.ts";
import { plan, run } from "./cli.ts";

afterEach(() => vi.unstubAllEnvs());

test("live spending needs an explicit bounded trial count and a valid selection", () => {
  expect(plan([]).repeats).toBe(0);
  expect(plan(["--live", "3"]).selection).toHaveLength(11);
  expect(plan(["--live", "1", "--case", "later-correction"]).selection).toHaveLength(1);
  for (const args of [
    ["--live", "4"],
    ["--live", "1", "--case", "unknown"],
    ["--live"],
    ["--live", "3", "extra"],
    ["--investigator", "unknown"],
    ["--limit", "0"],
    ["--limit", "1.5"],
    ["--limit", "soon"],
  ]) {
    expect(() => plan(args)).toThrow(Error);
  }
});

test("Codex investigates unless Claude is selected", () => {
  expect(plan([]).investigator.command).toBe("codex");
  expect(plan(["--investigator", "claude"]).investigator.command).toBe("claude");
});

test("each trial has two minutes unless the run sets another limit", () => {
  expect(plan([]).limitMs).toBe(120_000);
  expect(plan(["--limit", "300"]).limitMs).toBe(300_000);
});

const fakes = {
  codex: {
    read: '{"type":"item.completed","item":{"type":"mcp_tool_call","server":"friction","tool":"read_records","arguments":{},"status":"completed","result":"private"}}',
    search:
      '{"type":"item.completed","item":{"type":"command_execution","command":"rg blocked","status":"completed"}}',
    answer: [
      '{"type":"item.completed","item":{"type":"agent_message","text":"One lookup."}}',
      '{"type":"turn.completed","usage":{"input_tokens":11,"output_tokens":5}}',
    ],
  },
  claude: {
    read: [
      '{"type":"assistant","message":{"content":[{"type":"tool_use","id":"a","name":"mcp__friction__read_records","input":{}}]}}',
      '{"type":"user","message":{"content":[{"type":"tool_result","tool_use_id":"a","content":"private"}]}}',
    ].join("\n"),
    search: [
      '{"type":"assistant","message":{"content":[{"type":"tool_use","id":"a","name":"Bash","input":{"command":"rg blocked"}}]}}',
      '{"type":"user","message":{"content":[{"type":"tool_result","tool_use_id":"a","is_error":false,"content":"private"}]}}',
    ].join("\n"),
    answer: [
      '{"type":"result","subtype":"success","is_error":false,"result":"One lookup.","usage":{"input_tokens":1,"cache_creation_input_tokens":4,"cache_read_input_tokens":6,"output_tokens":5}}',
    ],
  },
};

test.each(["codex", "claude"] as const)(
  "the four %s trials share a Workspace and yield a reusable blind packet",
  async (investigator) => {
    using root = mkdtempDisposableSync(join(tmpdir(), "evaluation-"));
    const fake = fakes[investigator];
    writeFileSync(
      join(root.path, investigator),
      `#!/bin/sh
if [ "$1" = "--version" ]; then echo test; exit 0; fi
if [ -n "$FRICTION_EVAL_TOKEN" ]; then
  test -z "$(/bin/ls -A)" || exit 1
  echo '${fake.read}'
elif [ -n "$(/bin/ls -A)" ]; then
  test "$(/bin/ls -A | /usr/bin/wc -l)" -eq 5 || exit 1
  /bin/cat src_*.jsonl > "${root.path}/export"
  echo '${fake.search}'
fi
/bin/cat >/dev/null
${fake.answer.map((line) => `echo '${line}'`).join("\n")}
`,
      { mode: 0o700 },
    );
    vi.stubEnv("PATH", root.path);
    const name = "hidden-counterexample";
    const dir = await run(
      ["--case", name, "--live", "1", "--investigator", investigator],
      root.path,
    );
    expect(readFileSync(join(dir, "manifest.json"), "utf8")).toContain(
      `"investigator": "${investigator}"`,
    );
    const exported = readFileSync(join(root.path, "export"), "utf8")
      .trim()
      .split("\n")
      .map((line): unknown => JSON.parse(line));
    const saved = Schema.decodeUnknownSync(
      Schema.Struct({ records: Schema.Array(Schema.JsonObject) }),
    )(JSON.parse(readFileSync(join(dir, `${name}.json`), "utf8")));
    expect(exported).toHaveLength(saved.records.length);
    expect(exported).toEqual(expect.arrayContaining([...saved.records]));
    const key = prepare(dir, name);
    expect(key.map((k) => k.reads).toSorted((a, b) => a - b)).toEqual([0, 0, 1, 1]);
    expect(key.find((k) => k.condition === "files")?.tools).toBe(1);
    expect(key.map((k) => k.input_tokens)).toEqual([11, 11, 11, 11]);
    expect(key.map((k) => k.output_tokens)).toEqual([5, 5, 5, 5]);
    expect(readFileSync(join(dir, `${name}-blind.json`), "utf8")).toContain("One lookup.");
    expect(readFileSync(join(dir, `${name}-1-skill.json`), "utf8")).not.toContain("private");
    expect(() => prepare(dir, name)).toThrow(/EEXIST/);
  },
  90_000,
);

test("a trial that outlasts the limit is saved as a timeout and left out of the blind packet", async () => {
  using root = mkdtempDisposableSync(join(tmpdir(), "evaluation-"));
  writeFileSync(
    join(root.path, "codex"),
    `#!/bin/sh
if [ "$1" = "--version" ]; then echo test; exit 0; fi
if [ -n "$FRICTION_EVAL_TOKEN" ]; then exec /bin/sleep 30; fi
/bin/cat >/dev/null
${fakes.codex.answer.map((line) => `echo '${line}'`).join("\n")}
`,
    { mode: 0o700 },
  );
  vi.stubEnv("PATH", root.path);
  const name = "nothing-interesting";

  const dir = await run(["--case", name, "--live", "1", "--limit", "5"], root.path);
  const key = prepare(dir, name);

  expect(readFileSync(join(dir, "manifest.json"), "utf8")).toContain('"limitSeconds": 5');
  expect(readFileSync(join(dir, `${name}-1-mcp.json`), "utf8")).toContain('"timedOut": true');
  expect(key.map((entry) => entry.condition).toSorted()).toEqual(["files", "transcript"]);
  expect(readFileSync(join(dir, `${name}-key.json`), "utf8")).toMatch(
    /"timeouts": \[\s+\{\s+"group": 1,\s+"condition": "mcp"/,
  );
}, 90_000);

test("each trial writes temporary files where no other trial can find them", async () => {
  using root = mkdtempDisposableSync(join(tmpdir(), "evaluation-"));
  writeFileSync(
    join(root.path, "codex"),
    `#!/bin/sh
if [ "$1" = "--version" ]; then echo test; exit 0; fi
test -z "$(/bin/ls -A "$TMPDIR")" || exit 1
echo "$TMPDIR" > "${root.path}/tmp-$$"
/bin/cat >/dev/null
${fakes.codex.answer.map((line) => `echo '${line}'`).join("\n")}
`,
    { mode: 0o700 },
  );
  vi.stubEnv("PATH", root.path);

  await run(["--case", "nothing-interesting", "--live", "2"], root.path);

  const directories = readdirSync(root.path)
    .filter((name) => name.startsWith("tmp-"))
    .map((name) => readFileSync(join(root.path, name), "utf8").trim());
  expect(new Set(directories).size).toBe(8);
  expect(directories.filter((directory) => existsSync(directory))).toEqual([]);
}, 90_000);
