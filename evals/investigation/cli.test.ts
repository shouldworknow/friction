import { mkdtempDisposableSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { expect, test, vi, afterEach } from "vite-plus/test";
import { Schema } from "effect";
import { prepare } from "./review.ts";
import { plan, run } from "./cli.ts";

afterEach(() => vi.unstubAllEnvs());

test("live spending needs an explicit bounded trial count and a valid selection", () => {
  expect(plan([]).repeats).toBe(0);
  expect(plan(["--live", "3"]).selection).toHaveLength(8);
  expect(plan(["--live", "1", "--case", "later-correction"]).selection).toHaveLength(1);
  for (const args of [
    ["--live", "4"],
    ["--live", "1", "--case", "unknown"],
    ["--live"],
    ["--live", "3", "extra"],
  ]) {
    expect(() => plan(args)).toThrow(Error);
  }
});

test("the four trials share a Workspace and yield a reusable blind packet", async () => {
  using root = mkdtempDisposableSync(join(tmpdir(), "evaluation-"));
  writeFileSync(
    join(root.path, "codex"),
    `#!/bin/sh
if [ "$1" = "--version" ]; then echo test; exit 0; fi
if [ -n "$FRICTION_EVAL_TOKEN" ]; then
  test -z "$(/bin/ls -A)" || exit 1
  echo '{"type":"item.completed","item":{"type":"mcp_tool_call","server":"friction","tool":"read_records","arguments":{},"status":"completed","result":"private"}}'
elif [ -n "$(/bin/ls -A)" ]; then
  test "$(/bin/ls -A | /usr/bin/wc -l)" -eq 5 || exit 1
  /bin/cat src_*.jsonl > "${root.path}/export"
  echo '{"type":"item.completed","item":{"type":"command_execution","command":"rg blocked","status":"completed"}}'
fi
/bin/cat >/dev/null
echo '{"type":"item.completed","item":{"type":"agent_message","text":"One lookup."}}'
echo '{"type":"turn.completed","usage":{"input_tokens":11,"output_tokens":5}}'
`,
    { mode: 0o700 },
  );
  vi.stubEnv("PATH", root.path);
  const name = "hidden-counterexample";
  const dir = await run(["--case", name, "--live", "1"], root.path);
  const exported = readFileSync(join(root.path, "export"), "utf8")
    .trim()
    .split("\n")
    .map((line): unknown => JSON.parse(line));
  const saved = Schema.decodeUnknownSync(
    Schema.Struct({ records: Schema.Array(Schema.JsonObject) }),
  )(JSON.parse(readFileSync(join(dir, name + ".json"), "utf8")));
  expect(exported).toHaveLength(saved.records.length);
  expect(exported).toEqual(expect.arrayContaining([...saved.records]));
  const key = prepare(dir, name);
  expect(key.map((k) => k.reads).toSorted((a, b) => a - b)).toEqual([0, 0, 1, 1]);
  expect(key.find((k) => k.condition === "files")?.tools).toBe(1);
  expect(key.map((k) => k.output_tokens)).toEqual([5, 5, 5, 5]);
  expect(readFileSync(join(dir, name + "-blind.json"), "utf8")).toContain("One lookup.");
  expect(readFileSync(join(dir, name + "-1-skill.json"), "utf8")).not.toContain("private");
  expect(() => prepare(dir, name)).toThrow(/EEXIST/);
}, 90_000);
