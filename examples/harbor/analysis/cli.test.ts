import { existsSync, mkdtempDisposableSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { join, dirname } from "node:path";
import { assert, expect, test, vi } from "vite-plus/test";
import { main, run } from "./cli.ts";
import sample from "./sample.json" with { type: "json" };
import comparison from "./comparison.sample.json" with { type: "json" };

test("replays the sample without credentials and writes both outputs", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analysis-"));
  using log = vi.spyOn(console, "log").mockImplementation(() => {});

  expect(await main([], dir.path)).toBe(0);
  expect(log).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/^file:/));

  const url: unknown = log.mock.calls[0]?.[0];
  assert(typeof url === "string");
  const report = fileURLToPath(url);
  expect(readFileSync(report, "utf8")).toContain("Saved analysis");
  expect(existsSync(join(dirname(report), "trace.json"))).toBe(false);
  expect(JSON.parse(readFileSync(join(dirname(report), "analysis.json"), "utf8"))).toEqual(sample);
});

test("replaying the sample keeps the previous report available", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analysis-"));

  const first = await run([], dir.path);
  const second = await run([], dir.path);

  expect(dirname(second)).not.toBe(dirname(first));
  expect(readFileSync(first, "utf8")).toEqual(readFileSync(second, "utf8"));
});

test.each([["--live"], ["--codex", "other.json"], ["--codex", "--codex"]])(
  "rejects unsupported arguments %#",
  async (...args) => {
    await expect(run(args, ".")).rejects.toThrow("Usage");
  },
);

test("the command reports a usage error without writing a report", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analysis-"));
  const out = join(dir.path, "reports");
  using error = vi.spyOn(console, "error").mockImplementation(() => {});
  expect(await main(["--unknown"], out)).toBe(1);
  expect(error).toHaveBeenCalledExactlyOnceWith(
    "Usage: vp run analyze [--codex [--investigation <directory>]]",
  );
  expect(existsSync(out)).toBe(false);
});

test("compare replays the curated Comparison without generating a trace", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "comparison-"));
  const report = await run(["compare"], dir.path);
  const html = readFileSync(report, "utf8");
  expect(html).toContain("Saved comparison");
  expect(html).toContain("10 Runs");
  expect(html).not.toContain("These five Runs took place before");
  expect(JSON.parse(readFileSync(join(dirname(report), "analysis.json"), "utf8"))).toEqual(
    comparison,
  );
  expect(existsSync(join(dirname(report), "trace.json"))).toBe(false);
  await expect(run(["compare", "--live"], dir.path)).rejects.toThrow(
    "Usage: vp run compare [--codex]",
  );
});
