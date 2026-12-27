import { join } from "node:path";
import type { SourceType } from "@friction/sources/core";
import { homeVariable } from "@friction/agent-home";
import { cliCommand, shellQuote, type CliSettings } from "../commands.ts";
import { lines, sections, text, type Output } from "../output.ts";

/** A coding agent that can read a Workspace, and how a developer sets it up. */
export type CodingAgent = {
  type: SourceType;
  name: string;
  configure: (settings: CliSettings, client: string, home: string | undefined) => Output;
  start: (settings: CliSettings) => string;
  useSkill: string;
};

/** Repeats a custom configuration directory, so that a command works in any terminal. */
export function homePrefix({ type }: CodingAgent, home: string | undefined) {
  return home ? `${homeVariable(type)}=${shellQuote(home)} ` : "";
}

const helper = (settings: CliSettings, client: string) =>
  `${cliCommand(settings)} mcp headers --client ${client}`;
const mcpUrl = ({ port }: CliSettings) => `http://127.0.0.1:${port}/mcp`;

export const codex: CodingAgent = {
  type: "codex",
  name: "Codex",
  configure: configureCodex,
  start: ({ dev }) =>
    dev
      ? "Start Codex with codex -c mcp_servers.friction_dev.enabled=true in the project"
      : "Restart Codex in the project",
  useSkill: "Restart Codex to use $friction-investigate.",
};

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

const claude: CodingAgent = {
  type: "claude",
  name: "Claude Code",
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

export const agents = { codex, claude };
