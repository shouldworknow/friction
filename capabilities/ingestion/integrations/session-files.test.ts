import { mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vite-plus/test";
import { sessionsStartedIn } from "./session-files.ts";

test.for([
  ["/work/app", ["/work/app", "/work/app/web"]],
  ["/", ["/work/app", "/work/app/web", "/work/app-old"]],
] as const)("sessions started in %s or below it are found", async ([directory, found]) => {
  using home = mkdtempDisposableSync(join(tmpdir(), "friction-sessions-"));
  const started = ["/work/app", "/work/app/web", "/work/app-old"];
  const files = started.map((from, index) => {
    const path = join(home.path, `${index}.jsonl`);
    writeFileSync(path, `${from}\n`);
    return path;
  });

  const start = { lines: 1, read: (line: string) => line };
  const from = new Set<string | undefined>();
  for await (const { path } of sessionsStartedIn("codex", directory, async () => files, start))
    from.add(started[files.indexOf(path)]);

  expect(from).toEqual(new Set(found));
});
