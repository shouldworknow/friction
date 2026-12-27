import { existsSync, readdirSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve, sep } from "node:path";
import type { SessionControl } from "./analyst-process.ts";

// The repository holds reviewer expectations and saved reviews, which a model under test must not read.
const repository = join(import.meta.dirname, "../../..");

// On Linux, a sandbox covers what a link leads to, and Codex can't start if it has to cover the link
// itself. Elsewhere, a sandbox can match a path as written or as resolved, so a link gets both.
function resolved(path: string) {
  if (!existsSync(path)) return [path];
  const target = realpathSync(path);
  // A history that leads to /dev/null holds nothing, and commands can't work without /dev/null.
  const found = statSync(target);
  if (!found.isFile() && !found.isDirectory()) return [];
  return process.platform === "linux" ? [target] : [path, target];
}

// Codex CLI's installer puts the program here, and Codex can't start its sandbox without reading it.
const program = "packages";

// Hiding a parent can't be undone for a child, so a Codex home is hidden entry by entry.
function withoutProgram(home: string) {
  if (!existsSync(home) || !statSync(home).isDirectory()) return [home];
  const inProgram = join(realpathSync(home), program, sep);
  return readdirSync(home)
    .filter((name) => name !== program)
    .flatMap((name) => resolved(join(home, name)))
    .filter((path) => !path.startsWith(inProgram));
}

// Where common tools keep credentials in a home directory, and shells keep what was typed.
const credentials = [
  ".ssh",
  ".gnupg",
  ".password-store",
  ".local/share/keyrings",
  "Library/Keychains",
  ".aws",
  ".azure",
  ".config/gcloud",
  ".kube",
  ".docker",
  ".config/containers",
  ".config/gh",
  ".config/glab-cli",
  ".config/hub",
  ".config/git/credentials",
  ".git-credentials",
  ".netrc",
  ".npmrc",
  ".yarnrc.yml",
  ".pypirc",
  ".config/pip",
  ".gem/credentials",
  ".cargo/credentials",
  ".cargo/credentials.toml",
  ".m2/settings.xml",
  ".gradle/gradle.properties",
  ".terraform.d",
  ".terraformrc",
  ".vault-token",
  ".config/op",
  ".pgpass",
  ".my.cnf",
  ".env",
  ".bash_history",
  ".zsh_history",
  ".zsh_sessions",
  ".local/share/fish/fish_history",
];

// Where an installed Friction keeps its data. The caller may be a development instance, or an
// example that has no data of its own to hide.
const installedFriction = ".local/share/friction";

const named = (paths: readonly (string | undefined)[]) =>
  paths.filter((path) => path !== undefined).flatMap((path) => resolved(resolve(path)));

/**
 * What no analyst session may read: this repository, where either coding agent keeps its
 * unmasked sessions and sign-ins, common credentials, an installed Friction's data, and what the
 * caller hides. The rest of the machine stays readable, because the session needs its own tools.
 */
export function unreadable({ signIn, hidden = [] }: SessionControl, agent: "codex" | "claude") {
  const { CODEX_HOME, CLAUDE_CONFIG_DIR } = process.env;
  const home = homedir();
  const codexHomes = [
    join(home, ".codex"),
    CODEX_HOME,
    agent === "codex" ? signIn?.home : undefined,
  ];
  const claudeHomes = [
    join(home, ".claude"),
    join(home, ".claude.json"),
    CLAUDE_CONFIG_DIR,
    agent === "claude" ? signIn?.home : undefined,
  ];
  const inHome = [...credentials, installedFriction].map((path) => join(home, path));
  const paths = [
    ...named([repository, ...claudeHomes, ...inHome, ...hidden]),
    ...named(codexHomes).flatMap(withoutProgram),
  ];
  return [...new Set(paths)];
}
