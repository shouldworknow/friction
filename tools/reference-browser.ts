import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import { z } from "zod";

/**
 * Starts the browser the design system's screenshots come from: Chromium in
 * Playwright's image, for amd64 as in CI, so text renders as it does there.
 * It prints the endpoint for FRICTION_REFERENCE_BROWSER, reusing the
 * checkout's browser if it's running, and `stop` stops it.
 *
 * The browser answers only at a secret path, so web pages, other users and
 * other containers can't use it, nor reach this machine's localhost through
 * the tunnel the tests open for it. Its container is on a network of its own
 * and holds only the image, the workspace's Playwright and the font
 * configuration, and clients can't set the browser's flags.
 */

// Update with Playwright, from `docker buildx imagetools inspect` of the tag.
export const image = {
  version: "1.63.0",
  digest: "sha256:eff16c30e6f3f4af0a03fa4b706120d5e9b0891c344a27d64559aff5900a4a27",
};

/** The port the container publishes, which the host maps to a free one. */
const port = 3000;
const secretVariable = "FRICTION_REFERENCE_SECRET";
const label = "friction.configuration";

type Sources = {
  /** The directories of the workspace's `playwright` and `playwright-core`. */
  playwright: string;
  playwrightCore: string;
  /** The installed Playwright's version, which the image's must match. */
  version: string;
  tools: string;
};

/**
 * Each checkout gets its own browser and network, so one checkout's tests
 * don't stop another's.
 */
export function containerName(root: string): string {
  return `friction-reference-browser-${createHash("sha256").update(root).digest("hex").slice(0, 12)}`;
}

export function dockerArguments(name: string, sources: Sources): string[] {
  if (sources.version !== image.version) {
    throw new Error(
      `Playwright is ${sources.version}, but the reference browser's image is for ${image.version}. Update the image in tools/reference-browser.ts.`,
    );
  }
  const args = [
    "run",
    "--detach",
    "--init",
    `--name=${name}`,
    `--network=${name}`,
    "--platform=linux/amd64",
    `--publish=127.0.0.1::${port}`,
    // Its value comes from the launcher's environment, which keeps it out of
    // the machine's list of processes.
    `--env=${secretVariable}`,
    "--cap-drop=ALL",
    "--security-opt=no-new-privileges",
    `--volume=${sources.playwright}:/reference/node_modules/playwright:ro`,
    `--volume=${sources.playwrightCore}:/reference/node_modules/playwright-core:ro`,
    `--volume=${sources.tools}/reference-browser.server.ts:/reference/server.ts:ro`,
    `--volume=${sources.tools}/reference-browser.fonts.conf:/etc/fonts/local.conf:ro`,
    "--user=pwuser",
    `mcr.microsoft.com/playwright:v${image.version}-noble@${image.digest}`,
    "node",
    "/reference/server.ts",
  ];
  // A running browser started otherwise, such as from an older image, is replaced.
  const configuration = createHash("sha256").update(JSON.stringify(args)).digest("hex");
  return [...args.slice(0, -3), `--label=${label}=${configuration}`, ...args.slice(-3)];
}

/**
 * Resolves once the server at the URL answers, within the time given, unless
 * it stops first. An open port isn't enough: Docker accepts connections before
 * the server listens.
 */
export async function answering(
  url: string,
  withinMs: number,
  stillRunning: () => boolean = () => true,
): Promise<void> {
  const deadline = Date.now() + withinMs;
  while (!(await answers(url))) {
    if (!stillRunning()) throw new Error("The reference browser stopped.");
    if (Date.now() > deadline) throw new Error(`Nothing answered at ${url} in time.`);
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

async function answers(url: string): Promise<boolean> {
  try {
    await fetch(url, { signal: AbortSignal.timeout(1000) });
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
    tools: dirname(realpathSync(new URL(import.meta.url))),
  };
}

function docker(...args: string[]): string {
  return dockerWith({}, ...args);
}

function dockerWith(env: Record<string, string>, ...args: string[]): string {
  return execFileSync("docker", args, {
    encoding: "utf8",
    env: { ...process.env, ...env },
    stdio: ["ignore", "pipe", "inherit"],
  });
}

const container = z.object({
  State: z.object({ Running: z.boolean() }),
  Config: z.object({ Env: z.array(z.string()), Labels: z.record(z.string(), z.string()) }),
});

/**
 * The secret of a browser, as `docker inspect` describes it, if it's running
 * and was started as `args` would start it.
 */
export function reusableSecret(
  inspected: z.infer<typeof container>,
  args: string[],
): string | undefined {
  const configured = args.find((arg) => arg.startsWith(`--label=${label}=`));
  const secret = inspected.Config.Env.find((each) => each.startsWith(`${secretVariable}=`));
  const same = configured === `--label=${label}=${inspected.Config.Labels[label]}`;
  return inspected.State.Running && same ? secret?.slice(secretVariable.length + 1) : undefined;
}

/** The secret of the checkout's browser, if it can be reused, removing it otherwise. */
function reusable(name: string, args: string[]): string | undefined {
  const found = docker("ps", "--all", "--quiet", "--filter", `name=^${name}$`).trim();
  if (found === "") return undefined;
  const inspected = z.tuple([container]).parse(JSON.parse(docker("inspect", name)));
  const secret = reusableSecret(inspected[0], args);
  if (secret === undefined) docker("rm", "--force", name);
  return secret;
}

function running(name: string): boolean {
  return docker("inspect", "--format", "{{.State.Running}}", name).trim() === "true";
}

async function start(name: string): Promise<string> {
  const args = dockerArguments(name, workspaceSources());
  let secret = reusable(name, args);
  if (secret === undefined) {
    secret = randomBytes(32).toString("base64url");
    if (docker("network", "ls", "--quiet", "--filter", `name=^${name}$`).trim() === "") {
      docker("network", "create", name);
    }
    dockerWith({ [secretVariable]: secret }, ...args);
  }
  try {
    // Docker prints a mapping per address family, such as "127.0.0.1:49153".
    const published = Number(docker("port", name, String(port)).trim().split(":").at(-1));
    const endpoint = `127.0.0.1:${published}/${secret}`;
    await answering(`http://${endpoint}`, 60_000, () => running(name));
    return `ws://${endpoint}`;
  } catch (error) {
    console.error(docker("logs", name));
    throw error;
  }
}

function stop(name: string): void {
  docker("rm", "--force", name);
  if (docker("network", "ls", "--quiet", "--filter", `name=^${name}$`).trim() !== "") {
    docker("network", "rm", name);
  }
}

if (import.meta.main) {
  const name = containerName(dirname(dirname(realpathSync(new URL(import.meta.url)))));
  const [command] = process.argv.slice(2);
  if (command === undefined) console.log(await start(name));
  else if (command === "stop") stop(name);
  else throw new Error("Run it with no arguments to start the browser, or with stop.");
}
