import { existsSync, mkdtempDisposableSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, expect, test, vi } from "vite-plus/test";
import { run } from "./cli.ts";
import { harbor } from "./harbor.ts";

afterEach(() => vi.unstubAllEnvs());

const read = (file: string): unknown => JSON.parse(readFileSync(file, "utf8"));

function installCodex(dir: string, program: string) {
  writeFileSync(
    join(dir, "codex"),
    `#!${process.execPath}
const fs = require("node:fs");
const args = process.argv.slice(2);
const output = args[args.indexOf("--output-last-message")+1];
${program}`,
    { mode: 0o700 },
  );
  vi.stubEnv("PATH", dir);
}

test("Codex gets a fresh Records workspace and its validated Findings and events are saved", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  vi.stubEnv("UNRELATED_TEST_VARIABLE", "unrelated");
  const result = {
    findings: [
      { title: "Scope", claims: [{ statement: "A draft was requested.", evidence: ["TASK"] }] },
    ],
  };
  installCodex(
    dir.path,
    `
    const read = name => JSON.parse(fs.readFileSync(name,"utf8"));
    fs.writeFileSync(__dirname+"/invocation.json",JSON.stringify({
      files:fs.readdirSync("."), args, prompt:fs.readFileSync(0,"utf8"),
      records:read("records.json"),schema:read("analysis.schema.json"),
      unrelated:process.env.UNRELATED_TEST_VARIABLE
    }));
    fs.writeFileSync(__dirname+"/cwd",process.cwd());
    require("node:assert/strict").equal(args[args.indexOf("--sandbox")+1],"read-only");
    console.log(JSON.stringify({type:"turn.completed",usage:{output_tokens:42}}));
    fs.writeFileSync(output, ${JSON.stringify(JSON.stringify(result))});
  `,
  );
  const report = await run(["--codex"], dir.path);
  const invocation = read(join(dir.path, "invocation.json"));
  expect(invocation).toMatchObject({
    files: ["analysis.schema.json", "records.json"],
    records: harbor.records,
    schema: { additionalProperties: false, required: ["findings"] },
  });
  expect(invocation).not.toHaveProperty("unrelated");
  expect(invocation).toHaveProperty(
    "args",
    expect.arrayContaining([
      "exec",
      "--ephemeral",
      "--ignore-user-config",
      "--json",
      "--output-schema",
    ]),
  );
  expect(invocation).toHaveProperty("prompt", expect.stringContaining(harbor.goal));
  expect(invocation).toHaveProperty("prompt", expect.stringContaining(harbor.recordGuide));
  expect(invocation).toHaveProperty("prompt", expect.stringContaining("records.json"));
  expect(invocation).toHaveProperty("prompt", expect.not.stringContaining("R4.REF"));
  expect(existsSync(readFileSync(join(dir.path, "cwd"), "utf8"))).toBe(false);
  expect(read(join(dirname(report), "analysis.json"))).toEqual(result);
  expect(read(join(dirname(report), "trace.json"))).toMatchObject({
    events: [{ type: "turn.completed", usage: { output_tokens: 42 } }],
  });
  expect(readFileSync(report, "utf8")).toContain("A draft was requested.");
});

test("a failed Codex process cannot publish a partial result or leak diagnostics", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  installCodex(
    dir.path,
    `
    fs.writeFileSync(__dirname+"/cwd",process.cwd());
    fs.writeFileSync(output,'{"findings":[]}');
    console.error("sensitive diagnostic");
    process.exitCode = 2;
  `,
  );
  const reports = join(dir.path, "reports");
  await expect(run(["--codex"], reports)).rejects.toThrow(/^Codex analysis failed \(exit 2\)$/);
  expect(existsSync(readFileSync(join(dir.path, "cwd"), "utf8"))).toBe(false);
  expect(existsSync(reports)).toBe(false);
});

test("rejects unknown Record references and cleans up before publishing", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  installCodex(
    dir.path,
    `
    fs.writeFileSync(__dirname+"/cwd",process.cwd());
    console.log(JSON.stringify({type:"turn.completed"}));
    fs.writeFileSync(output, JSON.stringify({findings:[{title:"Scope",claims:[{statement:"A draft",evidence:["unknown"]}]}]}));
  `,
  );
  const reports = join(dir.path, "reports");
  await expect(run(["--codex"], reports)).rejects.toThrow("Unknown Evidence reference: unknown");
  expect(existsSync(readFileSync(join(dir.path, "cwd"), "utf8"))).toBe(false);
  expect(existsSync(reports)).toBe(false);
});

test("explains how to resolve a missing executable", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  vi.stubEnv("PATH", dir.path);
  await expect(run(["--codex"], dir.path)).rejects.toThrow("Install Codex CLI");
});

test.each([
  ["incomplete turn", '{"type":"turn.started"}', '{"findings":[]}'],
  ["failed turn", '{"type":"turn.failed"}', '{"findings":[]}'],
  ["malformed event", "private diagnostic", '{"findings":[]}'],
  ["malformed result", '{"type":"turn.completed"}', "private diagnostic"],
])("does not publish an analysis after a %s", async (_case, event, result) => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  installCodex(
    dir.path,
    `console.log(${JSON.stringify(event)});
     fs.writeFileSync(output, ${JSON.stringify(result)});`,
  );
  const reports = join(dir.path, "reports");
  await expect(run(["--codex"], reports)).rejects.toThrow(
    /^Codex analysis failed \(invalid output\)$/,
  );
  expect(existsSync(reports)).toBe(false);
});

test("distinguishes oversized diagnostics from a timeout without printing them", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  installCodex(dir.path, 'process.stderr.write("x".repeat(16 * 1024 * 1024 + 1));');
  const reports = join(dir.path, "reports");
  await expect(run(["--codex"], reports)).rejects.toThrow(
    /^Codex analysis exceeded the output limit\.$/,
  );
  expect(existsSync(reports)).toBe(false);
});
