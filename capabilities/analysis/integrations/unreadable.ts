import { existsSync, readdirSync, realpathSync, statSync } from "node:fs";
import { devNull, homedir } from "node:os";
import { join, resolve, sep } from "node:path";
import type { SessionControl } from "../core/analyst-session.ts";
import type { AnalystName } from "../core/analysts.ts";

// The repository holds reviewer expectations and saved reviews, which a model under test must not read.
const repository = join(import.meta.dirname, "../../..");

// On Linux, a sandbox covers what a link leads to, and Codex can't start if it has to cover the link
// itself. Elsewhere, a sandbox can match a path as written or as resolved, so a link gets both.
function resolved(path: string) {
  if (!existsSync(path)) return [path];
  const target = realpathSync(path);
  // A history that leads to /dev/null holds nothing, and commands can't work without /dev/null.
  if (target === devNull) return [];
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

// Where common tools keep credentials in a home directory.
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
  ".config/1Password",
  ".pgpass",
  ".my.cnf",
  ".config/sops",
  ".config/age",
  ".mylogin.cnf",
  ".smbcredentials",
  ".databrickscfg",
  ".snowflake",
  ".snowsql",
  ".dbt/profiles.yml",
  ".config/rclone",
  ".s3cfg",
  ".boto",
  ".oci",
  ".aliyun",
  ".config/doctl",
  ".config/hcloud",
  ".config/scw",
  ".fly",
  ".railway",
  ".pulumi/credentials.json",
  ".config/netlify",
  ".config/configstore",
  ".config/.wrangler",
  ".wrangler",
  ".cloudflared",
  ".config/stripe",
  ".config/ngrok",
  ".sentryclirc",
  ".local/share/com.vercel.cli",
  ".cache/huggingface/token",
  ".cache/huggingface/stored_tokens",
  ".kaggle",
  ".composer/auth.json",
  ".config/composer/auth.json",
  ".nuget/NuGet/NuGet.Config",
  ".config/NuGet",
  ".bundle/config",
  ".config/pypoetry",
  ".bunfig.toml",
  ".yarnrc",
  ".condarc",
  "Library/Application Support/com.vercel.cli",
  "Library/Application Support/doctl",
  "Library/Application Support/rclone",
  "Library/Application Support/sops",
  "Library/Application Support/ngrok",
  "Library/Application Support/pypoetry",
  "Library/Preferences/netlify",
  "Library/Preferences/.wrangler",
];

// Shells export credentials when they start, and keep what was typed. So do other prompts.
const shellFiles = [
  ".profile",
  ".bash_profile",
  ".bash_login",
  ".bashrc",
  ".bash_aliases",
  ".bashrc.d",
  ".zshenv",
  ".zprofile",
  ".zshrc",
  ".zlogin",
  ".zlogout",
  ".config/zsh",
  ".config/fish",
  ".config/nushell",
  "Library/Application Support/nushell",
  ".config/environment.d",
  ".env",
  ".envrc",
  ".bash_history",
  ".zsh_history",
  ".zsh_sessions",
  ".local/share/fish/fish_history",
  ".local/share/atuin",
  ".python_history",
  ".node_repl_history",
  ".irb_history",
  ".psql_history",
  ".mysql_history",
  ".mariadb_history",
  ".sqlite_history",
  ".rediscli_history",
  ".mongodb/mongosh",
];

// Where other coding agents keep their sessions and sign-ins.
const otherAgents = [
  ".gemini",
  ".cursor",
  ".config/cursor",
  ".config/Cursor",
  ".windsurf",
  ".config/Code",
  ".copilot",
  ".config/github-copilot",
  ".config/opencode",
  ".config/goose",
  ".local/share/opencode",
  ".codeium",
  ".continue",
  ".aider.conf.yml",
  "Library/Application Support/Cursor",
  ".config/Claude",
  "Library/Application Support/Claude",
];

// Where browsers keep cookies and saved passwords.
const browsers = [
  ".mozilla",
  ".config/mozilla",
  ".thunderbird",
  ".config/google-chrome",
  ".config/chromium",
  ".config/BraveSoftware",
  ".config/microsoft-edge",
  ".config/vivaldi",
  ".config/opera",
  "snap/firefox",
  "snap/chromium",
  ".var/app",
  "Library/Cookies",
  "Library/Safari",
  "Library/Containers/com.apple.Safari",
  "Library/Application Support/Google/Chrome",
  "Library/Application Support/Chromium",
  "Library/Application Support/BraveSoftware",
  "Library/Application Support/Microsoft Edge",
  "Library/Application Support/Firefox",
  "Library/Application Support/Arc",
  "Library/Application Support/Vivaldi",
  "Library/Application Support/com.operasoftware.Opera",
  "Library/Thunderbird",
];

// Where an installed Friction keeps its data. The caller may be a development instance, or an
// example that has no data of its own to hide.
const installedFriction = ".local/share/friction";

const named = (paths: readonly (string | undefined)[]) =>
  paths.filter((path) => path !== undefined).flatMap((path) => resolved(resolve(path)));

/**
 * What no analyst session may read: this repository, where coding agents keep their unmasked
 * sessions and sign-ins, common credentials, shell and browser files, an installed Friction's data,
 * and what the caller hides. The rest of the machine stays readable, because the session needs its
 * own tools.
 */
export function unreadable({ signIn, hidden = [] }: SessionControl, agent: AnalystName) {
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
    join(home, ".claude.json.backup"),
    CLAUDE_CONFIG_DIR,
    agent === "claude" ? signIn?.home : undefined,
  ];
  const inHome = [
    ...credentials,
    ...shellFiles,
    ...otherAgents,
    ...browsers,
    installedFriction,
  ].map((path) => join(home, path));
  const paths = [
    ...named([repository, ...claudeHomes, ...inHome, ...hidden]),
    ...named(codexHomes).flatMap(withoutProgram),
  ];
  return [...new Set(paths)];
}
