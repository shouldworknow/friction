import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import type { Readable } from "node:stream";
import { text } from "node:stream/consumers";
import { runtime } from "./mcp.ts";

const cli = join(import.meta.dirname, "../entrypoints/cli.ts");
const devServer = join(import.meta.dirname, "../entrypoints/dev.ts");

/** Reads what a server prints once it listens, which ends with how to open it. */
async function reported(output: Readable) {
  const lines = createInterface({ input: output, signal: AbortSignal.timeout(15_000) });
  let port = 0;
  for await (const line of lines) {
    port ||= Number(/http:\/\/127\.0\.0\.1:(\d+)/.exec(line)?.[1] ?? 0);
    if (port && line.endsWith(" open")) return { port, openCommand: line.trim() };
  }
  return undefined;
}

async function startServer(command: string[], cwd: string, env: NodeJS.ProcessEnv) {
  const child = spawn(process.execPath, command, { cwd, env, stdio: ["ignore", "pipe", "pipe"] });
  const exited = once(child, "exit");
  const stderr = text(child.stderr);
  const stop = async () => {
    child.kill("SIGINT");
    await exited;
  };

  const server = await reported(child.stdout);
  if (!server) {
    await stop();
    throw new Error(`Server failed: ${await stderr}`);
  }

  return {
    ...server,
    waitForExit: async () => {
      await exited;
      return { code: child.exitCode, stderr: await stderr };
    },
    [Symbol.asyncDispose]: stop,
  };
}

export async function startInProcess(dataRoot: string) {
  const { url, ...server } = await runtime(dataRoot);
  return { ...server, port: Number(url.port) };
}

export function sandbox() {
  const temp = mkdtempDisposableSync(join(tmpdir(), "friction-project-"));
  const home = join(temp.path, "user");
  mkdirSync(home, { mode: 0o700 });
  const env: NodeJS.ProcessEnv = {
    PATH: process.env["PATH"],
    HOME: home,
    FRICTION_PORT: "0",
    FRICTION_DEV_PORT: "0",
    FRICTION_DEV_DATA_DIR: join(temp.path, "development"),
  };
  const dataRoot = join(home, ".local/share/friction");
  async function serve(dev = false) {
    const command = dev ? [devServer] : [cli, "serve"];
    const setting = dev ? "FRICTION_DEV_PORT" : "FRICTION_PORT";
    const server = await startServer(command, temp.path, { ...env, [setting]: "0" });
    env[setting] = String(server.port);
    return server;
  }
  function run(cwd: string, ...args: string[]) {
    const result = spawnSync(process.execPath, [cli, ...args], {
      cwd,
      env,
      encoding: "utf8",
      timeout: 15_000,
    });
    if (result.error) throw result.error;
    return result;
  }
  function ok(cwd: string, ...args: string[]) {
    const result = run(cwd, ...args);
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  }
  function git(cwd: string, ...args: string[]) {
    const identity = ["-c", "user.name=Tester", "-c", "user.email=test@example.com"];
    const options = [...identity, "-c", "commit.gpgSign=false"];
    execFileSync("git", [...options, ...args], { cwd, env, stdio: "pipe" });
  }
  return {
    root: temp.path,
    serve,
    dataRoot,
    database: join(dataRoot, "postgres"),
    ok,
    run,
    git,
    home,
    [Symbol.dispose]: () => temp.remove(),
  };
}
