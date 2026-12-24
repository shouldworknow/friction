import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import { z } from "zod";

/**
 * Starts the browser the design system's screenshots come from: Chromium in
 * Playwright's image, for amd64 as in CI, so text renders alike on any machine.
 * It prints the endpoint for FRICTION_REFERENCE_BROWSER, and runs until
 * `docker stop friction-reference-browser`. Starting it again replaces it.
 *
 * The server only checks where a connection comes from when it listens on the
 * loopback, which it can't inside a container, so an unguessable path keeps
 * other pages and users out. The container holds only the image and the
 * workspace's Playwright, which serves the browser, and clients can't set its
 * flags.
 */
export const container = "friction-reference-browser";
export const port = 3000;

export type Sources = {
  /** The directories of the workspace's `playwright` and `playwright-core`. */
  playwright: string;
  playwrightCore: string;
  version: string;
  fonts: string;
};

export function dockerArguments(sources: Sources, path: string): string[] {
  return [
    "run",
    "--rm",
    "--init",
    "--detach",
    `--name=${container}`,
    "--platform=linux/amd64",
    `--publish=127.0.0.1:${port}:${port}`,
    `--volume=${sources.playwright}:/reference/node_modules/playwright:ro`,
    `--volume=${sources.playwrightCore}:/reference/node_modules/playwright-core:ro`,
    `--volume=${sources.fonts}:/etc/fonts/local.conf:ro`,
    "--user=pwuser",
    `mcr.microsoft.com/playwright:v${sources.version}-noble`,
    "node",
    "/reference/node_modules/playwright/cli.js",
    "run-server",
    `--port=${port}`,
    "--host=0.0.0.0",
    `--path=${path}`,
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

function workspaceSources(): Sources {
  const require = createRequire(import.meta.url);
  const manifest = realpathSync(require.resolve("playwright/package.json"));
  const core = createRequire(manifest).resolve("playwright-core/package.json");
  const { version } = z.object({ version: z.string() }).parse(require(manifest));
  return {
    playwright: dirname(manifest),
    playwrightCore: dirname(realpathSync(core)),
    version,
    fonts: realpathSync(new URL("reference-browser.fonts.conf", import.meta.url)),
  };
}

if (import.meta.main) {
  const path = `/${randomUUID()}/`;
  execFileSync("docker", ["rm", "--force", container], { stdio: "ignore" });
  execFileSync("docker", dockerArguments(workspaceSources(), path), {
    stdio: ["ignore", "ignore", "inherit"],
  });
  await answering(port, 60_000);
  console.log(`ws://127.0.0.1:${port}${path}`);
}
