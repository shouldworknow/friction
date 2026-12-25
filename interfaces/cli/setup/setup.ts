import { join } from "node:path";
import { Effect, Schema } from "effect";
import {
  cliCommand,
  parseOptions,
  serverCommand,
  shellQuote,
  type CliSettings,
} from "../commands.ts";
import { lines, sections, text, trustedLines } from "../output.ts";
import { Client } from "../access/contract.ts";
import { customCodexHome, unresolvedCodexHome } from "../codex-home.ts";
import { installSkill } from "./install-skill.ts";

const parseCommand = Schema.decodeUnknownSync(
  Schema.Tuple([Schema.Literal("setup"), Schema.Literal("codex")]),
);

function parse(args: readonly string[]) {
  const { positionals, values } = parseOptions(args, {
    client: { type: "string", default: "codex" },
    "install-skill": { type: "boolean", default: false },
  });
  parseCommand(positionals);
  return {
    client: Schema.decodeUnknownSync(Client)(values.client),
    install: values["install-skill"],
  };
}

function configureCodex(settings: CliSettings, client: string, home = "~/.codex") {
  const { port, dev } = settings;
  const entry = dev ? "[mcp_servers.friction_dev]" : "[mcp_servers.friction]";
  const helper = `${cliCommand(settings)} mcp headers --client ${client}`;
  return sections([
    lines([
      text`Add or update this entry in ${join(home, "config.toml")}. This grants no access.`,
      text`Use only one ${entry} block. Changing --client replaces the client for all projects using this entry.`,
    ]),
    lines([
      text`${entry}`,
      dev && text`enabled = false`,
      text`url = "http://127.0.0.1:${port}/mcp"`,
      text`http_headers_helper = ${JSON.stringify(helper)}`,
    ]),
  ]);
}

function connect(settings: CliSettings) {
  const start = settings.dev
    ? "Start Codex with codex -c mcp_servers.friction_dev.enabled=true"
    : "Restart Codex";
  return sections([
    lines([
      text`Start the server in a separate terminal if needed.`,
      text`  ${serverCommand(settings)}`,
    ]),
    lines([
      text`${start} in the project and check /mcp.`,
      text`You can discover list_sources and read_records without a grant. Reading Workspace data requires a grant.`,
    ]),
  ]);
}

function chooseWorkspace(settings: CliSettings) {
  const cli = cliCommand(settings);
  return lines([
    text`In your project directory, check the selected Workspace.`,
    text`  ${cli} workspace current`,
    text`If this project is unlinked, create and link a Workspace here.`,
    text`  ${cli} init`,
  ]);
}

function grantAccess(settings: CliSettings, client: string) {
  const cli = cliCommand(settings);
  return lines([
    text`Optional access for ${client}`,
    text`Grant only when needed. This allows reads of all Sources, including future imports,`,
    text`across all projects linked to this Workspace.`,
    text`  ${cli} access grant ${client}`,
    text`  ${cli} access status ${client}`,
    text`Reconnect Codex after granting access.`,
  ]);
}

function offerSkill(settings: CliSettings, client: string, home: string | undefined) {
  const environment = home ? `CODEX_HOME=${shellQuote(home)} ` : "";
  return lines([
    text`Optional — install or update the Investigation skill for all projects.`,
    text`  ${environment}${cliCommand(settings)} setup codex --install-skill --client ${client}`,
  ]);
}

export const setupCommand = Effect.fn(function* (
  settings: CliSettings,
  args: readonly string[],
  usage: string,
) {
  const { client, install } = yield* Effect.try({ try: () => parse(args), catch: () => usage });
  if (settings.port === 0)
    return yield* Effect.fail(
      `Set ${settings.dev ? "FRICTION_DEV_PORT" : "FRICTION_PORT"} to the actual port printed by the server, then repeat setup.`,
    );
  const home = yield* Effect.try({
    try: customCodexHome,
    catch: () => unresolvedCodexHome,
  });
  const skill = install
    ? trustedLines(yield* installSkill(settings.skillBundle, home))
    : offerSkill(settings, client, home);
  return sections([
    configureCodex(settings, client, home),
    connect(settings),
    chooseWorkspace(settings),
    grantAccess(settings, client),
    skill,
  ]);
});
