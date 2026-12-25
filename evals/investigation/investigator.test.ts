import { mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test, vi } from "vite-plus/test";
import { investigate, type Investigator } from "./investigator.ts";

afterEach(() => vi.unstubAllEnvs());

const workspace = {
  url: "http://127.0.0.1:5555/mcp",
  authorization: "Bearer private",
  sourceIds: ["src_a"],
  skill: "Investigate carefully.",
  records: [
    { ref: "src_a.R1", kind: "request", position: 1, sourceId: "src_a", content: "Find it." },
  ],
} as const;

function fake(script: string): Investigator & Disposable {
  const bin = mkdtempDisposableSync(join(tmpdir(), "investigator-bin-"));
  writeFileSync(join(bin.path, "codex"), `#!/bin/sh\n${script}\n`, { mode: 0o700 });
  vi.stubEnv("PATH", `${bin.path}:/bin:/usr/bin`);
  return {
    command: "codex",
    model: "test",
    profileVariable: "CODEX_HOME",
    arguments: () => [],
    readTrial: (stdout) => ({
      answer: stdout.trim(),
      usage: { input_tokens: 1, output_tokens: 1 },
      calls: [],
    }),
    [Symbol.dispose]: () => bin[Symbol.dispose](),
  };
}

test("an investigator that answers within the limit produces a trial", async () => {
  using investigator = fake("cat >/dev/null; echo Done.");

  const trial = await investigate(investigator, "transcript", "How?", workspace, 5000);

  expect(trial).toMatchObject({ condition: "transcript", answer: "Done." });
});

test("an investigator that runs past the limit times out instead of failing the run", async () => {
  using investigator = fake("exec sleep 30");

  const trial = await investigate(investigator, "transcript", "How?", workspace, 200);

  expect(trial).toMatchObject({ condition: "transcript", timedOut: true });
  expect(trial.elapsedMs).toBeGreaterThanOrEqual(200);
});

test("an investigator that exits with an error still fails the run", async () => {
  using investigator = fake("exit 3");

  await expect(investigate(investigator, "transcript", "How?", workspace, 5000)).rejects.toThrow(
    /failed/,
  );
});
