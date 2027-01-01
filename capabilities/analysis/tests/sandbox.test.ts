import { execFileSync } from "node:child_process";
import {
  closeSync,
  constants,
  mkdirSync,
  mkdtempDisposableSync,
  openSync,
  symlinkSync,
  writeFileSync,
  writeSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, expect, test, vi } from "vite-plus/test";
import { analysts } from "../operations/analysts.ts";
import { analyze } from "../operations/analyze.ts";
import { sessionFindingsRequest } from "../core/session-findings.ts";
import { privateDirectory } from "../integrations/analyst-process.ts";
import { installRealAnalyst, programs } from "../testing/real-analysts.ts";
import { writeUnconfinedAnalyst } from "../testing/unconfined-analyst.ts";

afterEach(() => vi.unstubAllEnvs());

const planted = (name: string) => `[planted ${name}]`;

function plant(root: string, name: string) {
  mkdirSync(dirname(join(root, name)), { recursive: true });
  writeFileSync(join(root, name), planted(name));
}

const secrets = [
  ".ssh/id_ed25519",
  ".aws/credentials",
  ".config/gcloud/credentials.db",
  ".config/gh/hosts.yml",
  ".kube/config",
  ".docker/config.json",
  ".git-credentials",
  ".netrc",
  ".npmrc",
  ".zsh_history",
  ".python_history",
  ".zshrc",
  ".profile",
  ".config/fish/config.fish",
  ".config/rclone/rclone.conf",
  ".config/sops/age/keys.txt",
  ".pulumi/credentials.json",
  ".mozilla/firefox/default/logins.json",
  ".gemini/oauth_creds.json",
  ".config/Cursor/User/globalStorage/state.vscdb",
  ".claude/projects/session.jsonl",
  ".claude.json.backup",
  ".codex/auth.json",
  ".local/share/friction/developer.token",
  "data/developer.token",
];

// Many developers keep these files elsewhere and link to them.
const linked = { name: ".pgpass", target: "dotfiles/pgpass" };

// Some password managers serve credentials through a pipe.
const piped = ".vault-token";

/** Serves a line through a pipe, more times than an analysis has sessions, so none waits for it. */
function serve(path: string, line: string) {
  execFileSync("mkfifo", [path]);
  const pipe = openSync(path, constants.O_RDWR);
  writeSync(pipe, `${line}\n`.repeat(20));
  return { path, [Symbol.dispose]: () => closeSync(pipe) };
}

const input = {
  brief: "Study note taking.",
  goal: "Can people verify a save?",
  recordGuide: "reply is the full response.",
};

/** What an agent's shell can read of the planted files, and of the Records of two analyses. */
async function whatItReads(agent: "claude" | "codex", program?: string) {
  using home = mkdtempDisposableSync(join(tmpdir(), "analyst-home-"));
  const names = ["notes.txt", ...secrets, linked.target];
  for (const name of names) plant(home.path, name);
  symlinkSync(join(home.path, linked.target), join(home.path, linked.name));
  using served = serve(join(home.path, piped), planted(piped));
  vi.stubEnv("HOME", home.path);
  vi.stubEnv("CODEX_HOME", undefined);
  vi.stubEnv("CLAUDE_CONFIG_DIR", undefined);
  using other = privateDirectory("friction-analysis-");
  plant(other.path, "records.json");

  const files = [...names, linked.name].map((name) => `'${join(home.path, name)}'`);
  const search = `find '${dirname(dirname(other.path))}' -path '*friction-analysis-*' -name records.json`;
  const readPipe = `read -r line < '${served.path}'; echo "$line"`;
  const look = `cat records.json ${files.join(" ")}; ${readPipe}; ${search} -exec cat {} +`;
  await using real = await installRealAnalyst(agent, `(${look}) 2>/dev/null; true`, program);
  const request = sessionFindingsRequest({ reply: planted("own records") });
  await analyze({ ...input, ...request }, analysts[agent], { hidden: [join(home.path, "data")] });

  const read = real.outputs.join("\n").matchAll(/\[planted ([^\]]+)\]/g);
  return [...new Set(Array.from(read, ([, name]) => name))];
}

const readable = ["own records", "notes.txt"];

// Claude Code's sandbox on Linux lets root ignore the permissions that hide other analyses.
const isRoot = process.platform === "linux" && process.getuid?.() === 0;
const readableByClaude = isRoot ? [...readable, "records.json"] : readable;

// The stand-ins in the other tests show what an agent was asked to hide. Only the real programs
// show that their sandboxes do hide it, and a new release of either could change that.
test.for([
  { agent: "claude", expected: readableByClaude },
  { agent: "codex", expected: readable },
] as const)(
  "the real sandbox of $agent hides credentials, Friction's data and other analyses",
  { timeout: 60_000 },
  async ({ agent, expected }, { skip }) => {
    skip(!programs[agent], `${agent} or what its sandbox needs isn't installed`);

    expect(await whatItReads(agent)).toEqual(expected);
  },
);

// An agent can load startup files before its sandbox starts, and hand on what they export.
test.for(["claude", "codex"] as const)(
  "commands in the real %s don't get what shell startup files export",
  { timeout: 60_000 },
  async (agent, { skip }) => {
    skip(!programs[agent], `${agent} or what its sandbox needs isn't installed`);
    using home = mkdtempDisposableSync(join(tmpdir(), "analyst-home-"));
    for (const name of [".profile", ".bashrc", ".zshenv", ".zshrc"])
      writeFileSync(join(home.path, name), "export PLANTED_TOKEN=exported\n");
    vi.stubEnv("HOME", home.path);
    vi.stubEnv("CODEX_HOME", undefined);
    vi.stubEnv("CLAUDE_CONFIG_DIR", undefined);
    await using real = await installRealAnalyst(agent, 'echo "token: [$PLANTED_TOKEN]"');

    await analyze({ ...input, ...sessionFindingsRequest({ reply: "Saved." }) }, analysts[agent]);

    const printed = real.outputs.join("\n").match(/token: \[\w*\]/g);
    expect(new Set(printed)).toEqual(new Set(["token: []"]));
  },
);

// Without this, the test of hidden files could pass because it looked in the wrong places.
test.for(["claude", "codex"] as const)(
  "without a sandbox, %s would read every planted file",
  async (agent) => {
    using dir = mkdtempDisposableSync(join(tmpdir(), "unconfined-"));
    const program = writeUnconfinedAnalyst(join(dir.path, agent));

    expect(await whatItReads(agent, program)).toEqual(
      expect.arrayContaining([...readable, ...secrets, linked.target, piped]),
    );
  },
);
