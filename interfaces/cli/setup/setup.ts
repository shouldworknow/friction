import { Effect } from "effect";
import { clientName } from "../access/client.ts";
import { cliCommand, parseOptions, serverCommand, type CliSettings } from "../commands.ts";
import { lines, sections, text, trustedLines } from "../output.ts";
import { customHome } from "@friction/agent-home";
import { chooseAgent, unresolvedHome } from "../agent-home.ts";
import { noMore, readArguments, type Usage } from "../usage.ts";
import { claude, codex, homePrefix, type CodingAgent } from "./agents.ts";
import { installSkill } from "./install-skill.ts";

export const setupUsage: Usage = [
  [
    "setup <codex|claude> [--client <name>] [--install-skill]",
    "Explain how to connect Codex or Claude Code and optionally install the Investigation skill",
  ],
];
const agents = { codex, claude };

function parse(args: readonly string[]) {
  const { positionals, values } = parseOptions(args, {
    client: { type: "string" },
    "install-skill": { type: "boolean", default: false },
  });
  const [, given, ...extra] = positionals;
  const name = chooseAgent("setup", given);
  noMore("setup", extra);
  return {
    agent: agents[name],
    client: clientName(values.client ?? name),
    install: values["install-skill"],
  };
}

function connect(agent: CodingAgent, settings: CliSettings) {
  return sections([
    lines([
      text`Start the server in a separate terminal if needed.`,
      text`  ${serverCommand(settings)}`,
    ]),
    lines([
      text`${agent.start(settings)} and check /mcp.`,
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

function grantAccess(agent: CodingAgent, settings: CliSettings, client: string) {
  const cli = cliCommand(settings);
  return lines([
    text`Optional access for ${client}`,
    text`Grant only when needed. This allows reads of all Sources, including future imports,`,
    text`across all projects linked to this Workspace.`,
    text`  ${cli} access grant ${client}`,
    text`  ${cli} access status ${client}`,
    text`Reconnect ${agent.name} after granting access.`,
  ]);
}

function offerSkill(
  agent: CodingAgent,
  settings: CliSettings,
  client: string,
  home: string | undefined,
) {
  return lines([
    text`Optional — install or update the Investigation skill for all projects.`,
    text`  ${homePrefix(agent, home)}${cliCommand(settings)} setup ${agent.type} --install-skill --client ${client}`,
  ]);
}

export const setupCommand = Effect.fn(function* (settings: CliSettings, args: readonly string[]) {
  const { agent, client, install } = yield* readArguments(setupUsage, () => parse(args));
  if (settings.port === 0)
    return yield* Effect.fail(
      `Set ${settings.variables.port} to the actual port printed by the server, then repeat setup.`,
    );
  const home = yield* Effect.try({
    try: () => customHome(agent.type),
    catch: () => unresolvedHome(agent.type),
  });
  const skill = install
    ? trustedLines(yield* installSkill(agent, settings.skillBundle, home))
    : offerSkill(agent, settings, client, home);
  return sections([
    agent.configure(settings, client, home),
    connect(agent, settings),
    chooseWorkspace(settings),
    grantAccess(agent, settings, client),
    skill,
  ]);
});
