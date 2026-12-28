import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { z } from "zod";

/**
 * Starts the browser the design system's screenshots come from: Chromium in
 * Playwright's image, for amd64 as in CI, so text renders as it does there.
 * It prints the endpoint for FRICTION_REFERENCE_BROWSER, and `stop` stops it.
 *
 * The tests open a tunnel from the browser to this machine's localhost. Only a
 * secret path and a network of its own keep web pages, other users and other
 * containers from using that tunnel.
 */

// Renovate updates this with Playwright, and finds it by the shape of these two lines.
// By hand, take the digest from `docker buildx imagetools inspect` of the tag.
export const image = {
  version: "1.63.0",
  digest: "sha256:eff16c30e6f3f4af0a03fa4b706120d5e9b0891c344a27d64559aff5900a4a27",
};

const containerPort = 3000;
const secretVariable = "FRICTION_REFERENCE_SECRET";
const label = "friction.configuration";

type Sources = {
  playwright: string;
  playwrightCore: string;
  version: string;
  tools: string;
};

function sha256(text: string) {
  return createHash("sha256").update(text).digest("hex");
}

export function containerName(checkout: string): string {
  return `friction-reference-browser-${sha256(checkout).slice(0, 12)}`;
}

export function dockerArguments(name: string, sources: Sources): string[] {
  if (sources.version !== image.version) {
    throw new Error(
      `Playwright is ${sources.version}, but the reference browser's image is for ${image.version}. Update the image in tools/reference-browser/reference-browser.ts.`,
    );
  }

  const options = [
    "--detach",
    "--init",
    `--name=${name}`,
    `--network=${name}`,
    "--platform=linux/amd64",
    `--publish=127.0.0.1::${containerPort}`,
    // Without a value, Docker reads it from the environment, which keeps the
    // secret out of the machine's list of processes.
    `--env=${secretVariable}`,
    "--cap-drop=ALL",
    "--security-opt=no-new-privileges",
    `--volume=${sources.playwright}:/reference/node_modules/playwright:ro`,
    `--volume=${sources.playwrightCore}:/reference/node_modules/playwright-core:ro`,
    `--volume=${sources.tools}/reference-browser.server.ts:/reference/server.ts:ro`,
    `--volume=${sources.tools}/reference-browser.fonts.conf:/etc/fonts/local.conf:ro`,
    "--user=pwuser",
  ];
  const server = [
    `mcr.microsoft.com/playwright:v${image.version}-noble@${image.digest}`,
    "node",
    "/reference/server.ts",
  ];

  const configuration = sha256(JSON.stringify(["run", ...options, ...server]));
  return ["run", ...options, `--label=${label}=${configuration}`, ...server];
}

// An open port isn't enough: Docker accepts connections before the server listens.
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

function docker(args: string[], env: Record<string, string> = {}): string {
  return execFileSync("docker", args, {
    encoding: "utf8",
    env: { ...process.env, ...env },
    stdio: ["ignore", "pipe", "inherit"],
  }).trim();
}

const container = z.object({
  State: z.object({ Running: z.boolean() }),
  Config: z.object({ Env: z.array(z.string()), Labels: z.record(z.string(), z.string()) }),
});

export function reusableSecret(
  { State, Config }: z.infer<typeof container>,
  args: string[],
): string | undefined {
  const startedTheSameWay = args.includes(`--label=${label}=${Config.Labels[label]}`);
  if (!State.Running || !startedTheSameWay) return undefined;

  const assignment = `${secretVariable}=`;
  const variable = Config.Env.find((each) => each.startsWith(assignment));
  return variable?.slice(assignment.length);
}

function containerExists(name: string): boolean {
  return docker(["ps", "--all", "--quiet", "--filter", `name=^${name}$`]) !== "";
}

function networkExists(name: string): boolean {
  return docker(["network", "ls", "--quiet", "--filter", `name=^${name}$`]) !== "";
}

function isRunning(name: string): boolean {
  return docker(["inspect", "--format", "{{.State.Running}}", name]) === "true";
}

function remove(name: string): void {
  if (containerExists(name)) docker(["rm", "--force", name]);
}

function secretOfRunning(name: string, args: string[]): string | undefined {
  if (!containerExists(name)) return undefined;
  const [inspected] = z.tuple([container]).parse(JSON.parse(docker(["inspect", name])));
  return reusableSecret(inspected, args);
}

function launch(name: string, args: string[]): string {
  remove(name);
  if (!networkExists(name)) docker(["network", "create", name]);

  const secret = randomBytes(32).toString("base64url");
  docker(args, { [secretVariable]: secret });
  return secret;
}

function publishedPort(name: string): string | undefined {
  // Docker prints a mapping per address family, such as "127.0.0.1:49153".
  return docker(["port", name, String(containerPort)])
    .split(":")
    .at(-1);
}

async function start(name: string): Promise<string> {
  const args = dockerArguments(name, workspaceSources());
  const secret = secretOfRunning(name, args) ?? launch(name, args);

  try {
    const endpoint = `127.0.0.1:${publishedPort(name)}/${secret}`;
    await answering(`http://${endpoint}`, 60_000, () => isRunning(name));
    return `ws://${endpoint}`;
  } catch (error) {
    console.error(docker(["logs", name]));
    throw error;
  }
}

function stop(name: string): void {
  remove(name);
  if (networkExists(name)) docker(["network", "rm", name]);
}

if (import.meta.main) {
  const checkout = realpathSync(join(import.meta.dirname, "../.."));
  const name = containerName(checkout);
  const [command] = process.argv.slice(2);
  if (command === undefined) console.log(await start(name));
  else if (command === "stop") stop(name);
  else throw new Error("Run it with no arguments to start the browser, or with stop.");
}
