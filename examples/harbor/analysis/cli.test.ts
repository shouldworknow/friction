import { existsSync, mkdtempDisposableSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { join, dirname } from "node:path";
import { assert, expect, test, vi } from "vite-plus/test";
import { main, run } from "./cli.ts";
import sample from "./sample.json" with { type: "json" };
import comparison from "./comparison.sample.json" with { type: "json" };

async function replay(args: string[]) {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analysis-"));
  const report = await run(args, dir.path);
  const analysis: unknown = JSON.parse(
    readFileSync(join(dirname(report), "analysis.json"), "utf8"),
  );
  return { html: readFileSync(report, "utf8"), files: readdirSync(dirname(report)), analysis };
}

test.each([
  { args: [], origin: "Saved analysis", saved: sample },
  { args: ["compare"], origin: "Saved comparison", saved: comparison },
])("$origin is replayed as saved, without a trace", async ({ args, origin, saved }) => {
  const { html, files, analysis } = await replay(args);

  expect(html).toContain(origin);
  expect(analysis).toEqual(saved);
  expect(files.toSorted()).toEqual(["analysis.json", "report.html"]);
});

test("the command prints the URL of the report", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analysis-"));
  using log = vi.spyOn(console, "log").mockImplementation(() => {});

  expect(await main([], dir.path)).toBe(0);

  expect(log).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/^file:/));
  const url: unknown = log.mock.calls[0]?.[0];
  assert(typeof url === "string");
  expect(existsSync(fileURLToPath(url))).toBe(true);
});

test("replaying the sample keeps the previous report available", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analysis-"));

  const first = await run([], dir.path);
  const second = await run([], dir.path);

  expect(dirname(second)).not.toBe(dirname(first));
  expect(readFileSync(first, "utf8")).toEqual(readFileSync(second, "utf8"));
});

test.each([
  ["--live"],
  ["--codex", "other.json"],
  ["--codex", "--codex"],
  ["--codex", "--claude"],
  ["--claude", "other.json"],
  ["--codex", "--investigation"],
  ["--codex", "--other", "directory"],
  ["--codex", "--investigation", "directory", "extra"],
])("analyze rejects unsupported arguments %#", async (...args: string[]) => {
  await expect(run(args, ".")).rejects.toThrow("Usage: vp run analyze");
});

test("compare rejects an unsupported mode", async () => {
  await expect(run(["compare", "--live"], ".")).rejects.toThrow(
    "Usage: vp run compare [--codex|--claude]",
  );
});

test("the command reports a usage error without writing a report", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analysis-"));
  const out = join(dir.path, "reports");
  using error = vi.spyOn(console, "error").mockImplementation(() => {});
  expect(await main(["--unknown"], out)).toBe(1);
  expect(error).toHaveBeenCalledExactlyOnceWith(
    "Usage: vp run analyze [--codex|--claude [--investigation <directory>]]",
  );
  expect(existsSync(out)).toBe(false);
});
