import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { z } from "zod";

/**
 * Serves the browser the design system's screenshots come from: Chromium in
 * Playwright's image, which draws text the same on every machine. The stories
 * connect to it when FRICTION_REFERENCE_BROWSER names its endpoint. The image
 * follows the workspace's Playwright, which serves the browser from within it.
 */
export const port = 3000;

export function dockerArguments(root: string, version: string, detached: boolean): string[] {
  return [
    "run",
    "--rm",
    "--init",
    ...(detached ? ["--detach"] : []),
    "--publish",
    `127.0.0.1:${port}:${port}`,
    "--volume",
    `${root}:/workspace:ro`,
    "--user",
    "pwuser",
    `mcr.microsoft.com/playwright:v${version}-noble`,
    "node",
    "/workspace/node_modules/playwright/cli.js",
    "run-server",
    `--port=${port}`,
    "--host=0.0.0.0",
    // Lets the tests set the browser's flags. Only this machine reaches the
    // port, and the browser lives only as long as its container.
    "--unsafe",
  ];
}

/**
 * Resolves once the server on the port answers, within the time given. An open
 * port isn't enough: Docker accepts connections before the server listens.
 */
export async function answering(onPort: number, withinMs: number): Promise<void> {
  const deadline = Date.now() + withinMs;
  while (!(await answers(onPort))) {
    if (Date.now() > deadline) throw new Error(`Nothing answered on port ${onPort} in time.`);
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

async function answers(onPort: number): Promise<boolean> {
  try {
    await fetch(`http://127.0.0.1:${onPort}/`);
    return true;
  } catch {
    return false;
  }
}

if (import.meta.main) {
  const detached = process.argv.includes("--detach");
  const { version } = z
    .object({ version: z.string() })
    .parse(createRequire(import.meta.url)("playwright/package.json"));
  execFileSync("docker", dockerArguments(process.cwd(), version, detached), {
    stdio: detached ? "ignore" : "inherit",
  });
  if (detached) await answering(port, 60_000);
}
