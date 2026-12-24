import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { runtime } from "./mcp.ts";

export const cli = join(import.meta.dirname, "../entrypoints/cli.ts");

async function startServer(cwd: string, env: NodeJS.ProcessEnv, dev: boolean) {
  const child = spawn(
    process.execPath,
    dev ? [join(import.meta.dirname, "../entrypoints/dev.ts")] : [cli, "serve"],
    {
      cwd,
      env: { ...env, FRICTION_PORT: "0", FRICTION_DEV_PORT: "0" },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let log = "";
  child.stderr.on("data", (chunk: Buffer) => {
    log += chunk.toString();
  });
  const exit = once(child, "close");
  const stop = async () => {
    child.kill("SIGINT");
    await exit;
  };
  try {
    const first = await Promise.race([
      once(child.stdout, "data", { signal: AbortSignal.timeout(15_000) }),
      exit,
    ]);
    const port = /http:\/\/127\.0\.0\.1:(\d+)/.exec(String(first[0]))?.[1];
    if (!port) throw new Error("Server failed: " + log);
    env[dev ? "FRICTION_DEV_PORT" : "FRICTION_PORT"] = port;
    return {
      port: Number(port),
      async waitForExit() {
        await once(child, "close", { signal: AbortSignal.timeout(5000) });
        return { code: child.exitCode, stderr: log };
      },
      [Symbol.asyncDispose]: stop,
    };
  } catch (error) {
    await stop();
    throw error;
  }
}

export async function startInProcess(database: string) {
  const { url, ...server } = await runtime(dirname(database));
  return { ...server, port: Number(url.port) };
}

export function sandbox() {
  const temp = mkdtempDisposableSync(join(tmpdir(), "friction-project-"));
  const home = join(temp.path, "user");
  mkdirSync(home, { mode: 0o700 });
  const env = {
    PATH: process.env["PATH"],
    HOME: home,
    FRICTION_PORT: "0",
    FRICTION_DEV_DATA_DIR: join(temp.path, "development"),
  };
  const database = join(home, ".local/share/friction/postgres");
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
    execFileSync(
      "git",
      [
        "-c",
        "user.name=Tester",
        "-c",
        "user.email=test@example.com",
        "-c",
        "commit.gpgSign=false",
        ...args,
      ],
      { cwd, env, stdio: "pipe" },
    );
  }
  return {
    root: temp.path,
    serve: (dev = false) => startServer(temp.path, env, dev),
    database,
    ok,
    run,
    git,
    home,
    [Symbol.dispose]: () => temp.remove(),
  };
}
