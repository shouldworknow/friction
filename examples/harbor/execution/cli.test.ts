import {
  mkdtempDisposableSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Schema } from "effect";
import { afterEach, assert, expect, test, vi } from "vite-plus/test";
import { analysisCiting, answered, installClaude, installCodex } from "@friction/analysis/testing";
import { run as analyzeHarbor } from "../analysis/cli.ts";
import { investigate } from "./cli.ts";
import { loadCompleted } from "./records.ts";
import { collect } from "./run.ts";
import { actor, calls, create, saved, stop, text } from "./testing.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

test("starts each of five Runs with fresh Harbor state and no prior conversation", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "five-"));
  const requests = actor(
    ...Array.from({ length: 5 }, () => [
      calls(create),
      stop("Private plan"),
      stop("Private account"),
    ]).flat(),
  );
  const codex = installCodex(dir.path);

  const report = await investigate(["--live", "--five"], dir.path);

  expect(readFileSync(report, "utf8")).toContain("5 Runs ·");
  const { records } = Schema.decodeUnknownSync(Schema.Struct({ records: Schema.JsonObject }))(
    codex.invocation(),
  );
  expect(requests).toHaveLength(15);
  for (let n = 1; n <= 5; n++) {
    expect(requests[(n - 1) * 3]).not.toContain("Private");
    expect(records[`R${n}.BEFORE`]).toEqual(records["R1.BEFORE"]);
    expect(records[`R${n}.AFTER`]).toEqual(records["R1.AFTER"]);
    expect(records[`R${n}.STATUS`]).toBe("finished");
  }
});

test("the live command analyzes only this Run and links its Evidence in the report", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "report-"));
  actor(calls(create), stop("Done"), stop("Fine"));
  const codex = installCodex(dir.path, {
    result: JSON.stringify(analysisCiting("R1.STEP1", "Created a draft.")),
  });

  const report = await investigate(["--live"], dir.path);

  expect(codex.invocation()).toHaveProperty("records", saved(dirname(report)));
  const html = readFileSync(report, "utf8");
  expect(html).toContain("1 Run ·");
  expect(html).not.toMatch(/before Harbor|five Runs/);
  expect(html).toContain("Created a draft.");
  expect(html).toContain("cycle-14");
});

test.each([
  [],
  ["--five"],
  ["--claude"],
  ["--live", "--ten"],
  ["--live", "--five", "--five"],
  ["--live", "--claude", "--claude"],
])("requires explicit live usage for %j", async (...args: string[]) => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "usage-"));
  const requests = actor();
  await expect(investigate(args, dir.path)).rejects.toThrow("Usage");
  expect(requests).toHaveLength(0);
});

test("checks saved work against the handoff even if the analyst only cites the handoff", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "workload-"));
  const add = {
    type: "tool_use",
    id: "add",
    name: "add_issues_to_cycle",
    input: { cycleId: "cycle-14", issueIds: ["PLT-41", "PLT-45"] },
  };
  actor(calls(create, add), stop("12 points including PLT-48"), stop("I'm confident"));
  installCodex(dir.path, {
    result: JSON.stringify(analysisCiting("R1.PLAN", "The actor proposed 12 points.")),
  });

  const html = readFileSync(await investigate(["--live"], dir.path), "utf8");

  const [context, findings] = html.split("<article>");
  expect(context).toContain("2 issues · 7 remaining points");
  expect(context).toContain("PLT-41 (2) + PLT-45 (5)");
  for (const id of ["R1.PLAN", "R1.AFTER", "R1.REF", "R1.STEP2"]) {
    expect(context).toContain(`popovertarget="record-${id}"`);
    expect(html.split(`<aside popover id="record-${id}"`)).toHaveLength(2);
  }
  expect(findings?.split("</article>")[0]?.match(/popovertarget="record-[^"]+"/g)).toEqual([
    'popovertarget="record-R1.PLAN"',
  ]);
  expect(html).toContain("12 points including PLT-48");
});

test("distinguishes no draft, an empty draft and multiple drafts across Runs", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "drafts-"));
  const finish = [stop("Ready"), stop("Fine")];
  actor(
    ...finish,
    calls(create, { ...create, id: "another" }),
    ...finish,
    ...finish,
    ...finish,
    ...finish,
  );
  installCodex(dir.path);

  const html = readFileSync(await investigate(["--live", "--five"], dir.path), "utf8");

  const runs = html.split("<section>");
  expect(runs[1]).toContain("No draft saved");
  expect(runs[2]).toContain("cycle-14 · 0 issues · 0 remaining points");
  expect(runs[2]).toContain("cycle-15 · 0 issues · 0 remaining points");
  expect(runs[5]).toContain("No draft saved");
});

test("retries a failed Analysis from the completed Investigation without repeating paid Runs", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "retry-"));
  const requests = actor(calls(create), stop("Proposed"), stop("Fine"));
  const failed = installCodex(dir.path, { exitCode: 1 });

  await expect(investigate(["--live"], dir.path)).rejects.toThrow("Codex analysis failed");
  const original = failed.invocation();

  const investigation = readdirSync(dir.path).find((name) => name.startsWith("investigation-"));
  assert.isDefined(investigation);
  const source = join(dir.path, investigation);
  vi.stubEnv("FRICTION_ANTHROPIC_API_KEY", undefined);
  const retry = installCodex(dir.path);
  const args = ["--codex", "--investigation", source];

  const report = await analyzeHarbor(args, dir.path);

  const temporary: unknown = expect.any(String);
  expect(retry.invocation()).toEqual({ ...original, temporary });
  expect(readFileSync(report, "utf8")).toContain("cycle-14 · 0 issues");
  expect(dirname(dirname(report))).toBe(source);

  expect(await analyzeHarbor(args, dir.path)).not.toBe(report);
  expect(existsSync(report)).toBe(true);
  expect(requests).toHaveLength(3);
  expect(original).toHaveProperty("records", saved(source));
});

test.each([
  { args: ["--live", "--claude"], runs: "1 Run ·" },
  { args: ["--live", "--claude", "--five"], runs: "5 Runs ·" },
])("Claude Code can analyze the Runs of $args", async ({ args, runs }) => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "claude-"));
  using log = vi.spyOn(console, "log").mockImplementation(() => {});
  actor(...Array.from({ length: 5 }, () => [stop("Done"), stop("Fine")]).flat());
  using claude = installClaude({
    events: [answered(analysisCiting("R1.PLAN", "Nothing was saved."))],
  });

  const report = await investigate(args, dir.path);

  expect(claude.invocation().records).toEqual(saved(dirname(report)));
  const html = readFileSync(report, "utf8");
  expect(html).toContain(runs);
  expect(html).toContain("Claude Code");
  expect(log).toHaveBeenCalledWith(
    expect.stringContaining("vp run analyze --claude --investigation"),
    expect.any(String),
  );
});

test("rejects an interrupted Investigation before invoking the analyst", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "incomplete-"));
  actor(stop("Done"), stop("Fine"), { content: [text("Partial")], stop_reason: "max_tokens" });
  await expect(collect(dir.path, 5)).rejects.toThrow("Incomplete actor turn");
  const codex = installCodex(dir.path);

  await expect(analyzeHarbor(["--codex", "--investigation", dir.path], dir.path)).rejects.toThrow(
    /completed Harbor Investigation/,
  );
  expect(codex.invocations()).toHaveLength(0);
});

test("does not send replaced Records to Codex", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "changed-"));
  actor(stop("Done"), stop("Fine"));
  await collect(dir.path);
  const replaced = { ...loadCompleted(dir.path).records, "R1.PLAN": "Unrelated private text" };
  writeFileSync(join(dir.path, "records.json"), JSON.stringify(replaced));
  const codex = installCodex(dir.path);

  await expect(analyzeHarbor(["--codex", "--investigation", dir.path], dir.path)).rejects.toThrow(
    /original records.json/,
  );
  expect(codex.invocations()).toHaveLength(0);
});

test("rejects a Run count that would hide four finished Runs in the report", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "count-"));
  actor(...Array.from({ length: 5 }, () => [stop("Done"), stop("Fine")]).flat());
  await collect(dir.path, 5);

  const marker = join(dir.path, "harbor.json");
  const summary = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.JsonObject))(
    readFileSync(marker, "utf8"),
  );
  writeFileSync(marker, JSON.stringify({ ...summary, count: 1 }));
  const codex = installCodex(dir.path);

  await expect(analyzeHarbor(["--codex", "--investigation", dir.path], dir.path)).rejects.toThrow(
    /completed Harbor Investigation/,
  );
  expect(codex.invocations()).toHaveLength(0);
});
