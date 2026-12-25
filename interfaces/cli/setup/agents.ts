import { realpathSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve, sep } from "node:path";
import type { SourceType } from "@friction/sources/core";
import { cliCommand, shellQuote, type CliSettings } from "../commands.ts";
import { lines, sections, text, type Output } from "../output.ts";

/** A coding agent that can read a Workspace, and how a developer sets it up. */
export type CodingAgent = {
  type: SourceType;
  name: string;
  directory: string;
  homeVariable: string;
  /** Where the developer moved the agent's configuration, if they did. */
  home: () => string | undefined;
  configure: (settings: CliSettings, client: string, home: string | undefined) => Output;
  start: (settings: CliSettings) => string;
  useSkill: string;
};

export function agentHome({ directory }: CodingAgent) {
  return join(homedir(), directory);
}

/** Repeats a custom configuration directory, so that a command works in any terminal. */
export function homePrefix({ homeVariable }: CodingAgent, home: string | undefined) {
  return home ? `${homeVariable}=${shellQuote(home)} ` : "";
}

const helper = (settings: CliSettings, client: string) =>
  `${cliCommand(settings)} mcp headers --client ${client}`;
const mcpUrl = ({ port }: CliSettings) => `http://127.0.0.1:${port}/mcp`;

export const codex: CodingAgent = {
  type: "codex",
  name: "Codex",
  directory: ".codex",
  homeVariable: "CODEX_HOME",
  home: codexHome,
  configure: configureCodex,
  start: ({ dev }) =>
    dev
      ? "Start Codex with codex -c mcp_servers.friction_dev.enabled=true in the project"
      : "Restart Codex in the project",
  useSkill: "Restart Codex to use $friction-investigate.",
};

function codexHome() {
  const home = process.env["CODEX_HOME"];
  if (!home) return undefined;
  // Resolve symlinks before ".." as Codex does, even if the final directory is new.
  const parts = home.split(sep);
  const parent = parts.lastIndexOf("..");
  if (parent < 0) return resolve(home);
  const existing = realpathSync.native(parts.slice(0, parent + 1).join(sep));
  return join(existing, ...parts.slice(parent + 1));
}

function configureCodex(settings: CliSettings, client: string, home = "~/.codex") {
  const entry = settings.dev ? "[mcp_servers.friction_dev]" : "[mcp_servers.friction]";
  return sections([
    lines([
      text`Add or update this entry in ${join(home, "config.toml")}. This grants no access.`,
      text`Use only one ${entry} block. Changing --client replaces the client for all projects using this entry.`,
    ]),
    lines([
      text`${entry}`,
      settings.dev && text`enabled = false`,
      text`url = "${mcpUrl(settings)}"`,
      text`http_headers_helper = ${JSON.stringify(helper(settings, client))}`,
    ]),
  ]);
}

export const claude: CodingAgent = {
  type: "claude",
  name: "Claude Code",
  directory: ".claude",
  homeVariable: "CLAUDE_CONFIG_DIR",
  home: () => {
    const home = process.env["CLAUDE_CONFIG_DIR"];
    return home ? resolve(home) : undefined;
  },
  configure: configureClaude,
  start: ({ dev }) =>
    dev
      ? "Run the claude command above in the project"
      : "Restart Claude Code in the project, trust the folder if asked",
  useSkill: "Start a new Claude Code session to use /friction-investigate.",
};

function configureClaude(settings: CliSettings, client: string, home: string | undefined) {
  const server = {
    type: "http",
    url: mcpUrl(settings),
    headersHelper: helper(settings, client),
  };
  const command = `${homePrefix(claude, home)}claude`;
  if (settings.dev) {
    const config = { mcpServers: { friction_dev: server } };
    return lines([
      text`Start Claude Code with the development server. This saves no configuration and grants no access.`,
      text`  ${command} --mcp-config ${shellQuote(JSON.stringify(config))}`,
    ]);
  }

  // Claude Code runs the helper of a server for all projects outside the project,
  // where Friction can't tell which Workspace to use.
  return sections([
    lines([
      text`Run this in the directory of each project that uses Friction. This grants no access.`,
      text`  ${command} mcp add-json --scope local friction ${shellQuote(JSON.stringify(server))}`,
    ]),
    lines([
      text`Keep the local scope. With user scope, Friction can't tell which project you're in.`,
      text`To replace an earlier entry, remove it first.`,
      text`  ${command} mcp remove --scope local friction`,
      text`Claude Code reads Workspace data only in folders you've told it to trust.`,
    ]),
  ]);
}
