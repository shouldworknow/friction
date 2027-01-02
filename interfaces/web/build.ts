import { spawnSync } from "node:child_process";
import { globSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "../..");
const designSystem = join(root, "foundations/design-system");
/** Files and directories of ours that the pages are made from. */
export const madeFrom = [
  join(import.meta.dirname, "src"),
  join(import.meta.dirname, "agents.ts"),
  join(import.meta.dirname, "nonce.ts"),
  join(import.meta.dirname, "vite.config.ts"),
  join(designSystem, "src"),
  join(designSystem, "panda.config.ts"),
  // The pages share rules with the server, and a rule can use those of other capabilities.
  ...globSync(join(root, "capabilities/*/core")),
  join(root, "pnpm-lock.yaml"),
];

const modified = (path: string) => statSync(path, { throwIfNoEntry: false })?.mtimeMs ?? 0;

function lastModified(path: string): number {
  if (!statSync(path).isDirectory()) return modified(path);
  const within = readdirSync(path, { recursive: true, encoding: "utf8" });
  return Math.max(...within.map((name) => modified(join(path, name))));
}

/** Whether something the pages are made from changed after they were built. */
const isStale = (built: string) =>
  madeFrom.some((source) => lastModified(source) > modified(built));

/** Builds the pages if their source changed, such as after an update that installed nothing. */
export function buildPages() {
  if (!isStale(join(import.meta.dirname, "dist/server/server.js"))) return;
  const command = join(root, "node_modules/.bin/vp");
  const { status, stderr, error } = spawnSync(command, ["run", "-r", "--if-present", "prepare"], {
    cwd: root,
    // A build during tests must also suit the server.
    env: { ...process.env, NODE_ENV: "production" },
    encoding: "utf8",
  });
  if (status !== 0) throw new Error(`Cannot build the pages.\n${error?.message ?? stderr}`);
}
