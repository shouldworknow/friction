import { existsSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { developer } from "@friction/access/testing";
import { completed, installCodex } from "@friction/analysis/testing";
import { investigate } from "@friction/investigations";
import type { SourceId } from "@friction/sources/core";
import { Effect } from "effect";
import { expect, vi } from "vite-plus/test";
import type { runtime } from "./mcp.ts";

type Settings = Awaited<ReturnType<typeof runtime>>["settings"];

/** Puts a stand-in for Codex in place that never answers, and creates `started` once it's asked. */
export function installEndlessAnalyst() {
  const dir = mkdtempDisposableSync(join(tmpdir(), "friction-analyst-"));
  const started = join(dir.path, "started");
  writeFileSync(
    join(dir.path, "codex"),
    `#!/bin/sh\n[ "$1" = --version ] && echo codex-cli 0.180.0 && exit\n: > "${started}"\nwhile :; do sleep 0.05; done\n`,
    { mode: 0o700 },
  );
  vi.stubEnv("PATH", `${dir.path}:${process.env["PATH"] ?? ""}`);
  return { dir, started, [Symbol.dispose]: () => dir.remove() };
}

/** Asks the server for an Analysis whose analyst never answers, until `leave` gives it up. */
export async function analysisUnderWay(settings: Settings, workspace: string) {
  const { dir, started } = installEndlessAnalyst();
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

interface Investigated {
  question?: string;
  sources?: SourceId[];
  findings: object[];
}

/** Investigates as `analyze` does, with a stand-in for Codex that answers with these Findings. */
export function investigated(workspace: string, { question, sources, findings }: Investigated) {
  const start = Effect.sync(() => {
    const dir = mkdtempDisposableSync(join(tmpdir(), "friction-analyst-"));
    const path = process.env["PATH"] ?? "";
    const reply = { events: JSON.stringify(completed), result: JSON.stringify({ findings }) };
    installCodex(dir.path, reply);
    vi.stubEnv("PATH", `${dir.path}:${path}`);
    return { dir, path };
  });
  return Effect.acquireUseRelease(
    start,
    ({ dir }) =>
      investigate(
        {
          investigate: developer.authorize("investigations.start", workspace),
          read: developer.authorize("sources.read", workspace),
        },
        { sources, question, analyst: "codex", agentHome: dir.path, hidden: [] },
      ).pipe(Effect.map(({ investigation }) => investigation)),
    ({ dir, path }) =>
      Effect.sync(() => {
        vi.stubEnv("PATH", path);
        dir.remove();
      }),
  );
}
