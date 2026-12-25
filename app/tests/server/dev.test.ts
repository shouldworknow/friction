import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdtempDisposableSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, vi } from "vite-plus/test";

test("closing the terminal releases the Workspace database", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-dev-"));
  const pidFile = join(data.path, "postgres", "postmaster.pid");
  const child = spawn(process.execPath, ["dev.ts"], {
    cwd: join(import.meta.dirname, "../../entrypoints"),
    env: { ...process.env, FRICTION_DEV_PORT: "0", FRICTION_DEV_DATA_DIR: data.path },
    stdio: ["ignore", "pipe", "inherit"],
  });
  const exit = once(child, "exit");
  try {
    await Promise.race([once(child.stdout, "data", { signal: AbortSignal.timeout(10_000) }), exit]);
    expect(existsSync(pidFile)).toBe(true);
    const stopped = once(child, "exit", { signal: AbortSignal.timeout(5_000) });
    child.kill("SIGHUP");
    await stopped;
    expect(existsSync(pidFile)).toBe(false);
  } finally {
    child.kill();
    await exit;
    await stopOrphan(pidFile);
  }
}, 20_000);

async function stopOrphan(pidFile: string) {
  if (!existsSync(pidFile)) return;
  const pid = Number.parseInt(readFileSync(pidFile, "utf8"), 10);
  if (pid > 1) process.kill(pid, "SIGINT");
  await vi.waitFor(() => expect(existsSync(pidFile)).toBe(false));
}
