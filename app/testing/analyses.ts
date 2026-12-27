import { existsSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect } from "effect";
import { expect, vi } from "vite-plus/test";
import type { runtime } from "./mcp.ts";

type Settings = Awaited<ReturnType<typeof runtime>>["settings"];

/** Asks the server for an Analysis whose analyst never answers, until `leave` gives it up. */
export async function analysisUnderWay(settings: Settings, workspace: string) {
  const dir = mkdtempDisposableSync(join(tmpdir(), "friction-analyst-"));
  const started = join(dir.path, "started");
  writeFileSync(
    join(dir.path, "codex"),
    `#!/bin/sh\n[ "$1" = --version ] && echo codex-cli 0.180.0 && exit\n: > "${started}"\nwhile :; do sleep 0.05; done\n`,
    { mode: 0o700 },
  );
  vi.stubEnv("PATH", `${dir.path}:${process.env["PATH"] ?? ""}`);
  const leaving = new AbortController();
  const request = {
    action: "analyze",
    selection: { type: "name", name: workspace },
    analyst: "codex",
  };
  const waiting = fetch(`http://127.0.0.1:${settings.port}/api/analyses`, {
    method: "POST",
    headers: {
      authorization: String(await Effect.runPromise(settings.authorization)),
      "content-type": "application/json",
    },
    body: JSON.stringify(request),
    signal: leaving.signal,
  }).then(
    () => "answered",
    () => "gone",
  );
  await vi.waitFor(() => expect(existsSync(started)).toBe(true), 5000);
  return {
    leave: async () => {
      leaving.abort();
      await waiting;
    },
    [Symbol.dispose]: () => dir[Symbol.dispose](),
  };
}
