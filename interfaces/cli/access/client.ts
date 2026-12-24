import { join } from "node:path";
import { parseArgs } from "node:util";
import { Effect, Schema } from "effect";
import { mcpAuthorization } from "@friction/access/core";
import { codexHome, installSkill } from "./install-skill.ts";
import { accessPath, Client } from "./contract.ts";
import { commandName, workspaceRecovery, workspaceSelection } from "../workspaces/client.ts";
import { Workspace, WorkspaceFailure } from "../workspaces/contract.ts";
import { developerRequest } from "../developer-client.ts";
import { cliCommand, serverCommand, shellQuote, type CliSettings } from "../commands.ts";

export function isAccessCommand(args: readonly string[]) {
  return ["access", "setup", "mcp"].includes(commandName(args) ?? "");
}

function setup(settings: CliSettings, client: string, home: string | undefined) {
  const { port, dev } = settings;
  const cli = cliCommand(settings);
  const helper = cli + " mcp headers --client " + client;
  const config = join(home ?? "~/.codex", "config.toml");
  const entry = dev ? "[mcp_servers.friction_dev]" : "[mcp_servers.friction]";
  return `Add or update this entry in ${config}. This grants no access.
Use only one ${entry} block. Changing --client replaces the client for all projects using this entry.

${entry}${dev ? "\nenabled = false" : ""}
url = "http://127.0.0.1:${port}/mcp"
http_headers_helper = ${JSON.stringify(helper)}

Start the server in a separate terminal if needed.
  ${serverCommand(settings)}

${dev ? "Start Codex with codex -c mcp_servers.friction_dev.enabled=true" : "Restart Codex"} in the project and check /mcp.
You can discover list_sources and read_records without a grant. Reading Workspace data requires a grant.

In your project directory, check the selected Workspace.
  ${cli} workspace current
If this project is unlinked, create and link a Workspace here.
  ${cli} init

Optional access for ${client}
Grant only when needed. This allows reads of all Sources, including future imports,
across all projects linked to this Workspace.
  ${cli} access grant ${client}
  ${cli} access status ${client}
Reconnect Codex after granting access.`;
}

function parseAccess(positionals: string[], name: string | undefined) {
  const [, action, client] = positionals;
  if (action === "list" && positionals.length === 2) return { action, name } as const;
  if (positionals.length !== 3) throw new Error();
  return {
    action: Schema.decodeUnknownSync(Schema.Literals(["grant", "revoke", "status"]))(action),
    client: Schema.decodeUnknownSync(Client)(client),
    name,
  };
}

function option(values: string[] | undefined) {
  if (!values) return undefined;
  if (values.length !== 1 || !values[0]) throw new Error();
  return values[0];
}

function installRequested(command: string | undefined, flag: boolean[] | undefined) {
  if (!flag) return false;
  if (command !== "setup" || flag.length !== 1) throw new Error();
  return true;
}

function parse(args: readonly string[]) {
  const { positionals, values } = parseArgs({
    args: [...args],
    allowPositionals: true,
    options: {
      client: { type: "string", multiple: true },
      "install-skill": { type: "boolean", multiple: true },
      workspace: { type: "string", multiple: true },
    },
  });
  const [command, action] = positionals;
  const install = installRequested(command, values["install-skill"]);
  const name = option(values.workspace);
  if (command === "access" && !values.client) return parseAccess(positionals, name);
  if (positionals.length !== 2) throw new Error();
  const client = Schema.decodeUnknownSync(Client)(option(values.client) ?? "codex");
  if (command === "setup" && action === "codex" && !name)
    return { action: "setup", client, install } as const;
  if (command === "mcp" && action === "headers") return { action, client, name } as const;
  throw new Error();
}

const headers = Schema.Struct({
  headers: Schema.Struct({
    Authorization: Schema.optionalKey(Schema.String.check(Schema.isPattern(mcpAuthorization))),
  }),
});

const report = Schema.Struct({
  workspace: Workspace,
  grants: Schema.Array(
    Schema.Struct({
      client: Client,
      grantedAt: Schema.String,
      lastUsedAt: Schema.NullOr(Schema.String),
      credential: Schema.Literals(["ready", "missing", "invalid"]),
    }),
  ),
  changed: Schema.Boolean,
});

function grantTitle(where: string, grant: (typeof report.Type.grants)[number], changed: boolean) {
  const { client, credential } = grant;
  if (credential !== "ready")
    return `A grant exists for ${client} in ${where}, but its credential is ${credential}. Replace it to enable reads.`;
  return `${client} ${changed ? "now" : "already"} has read access to all Sources in ${where}, including future imports.`;
}

function describe(
  settings: CliSettings,
  command: ReturnType<typeof parseAccess>,
  { workspace, grants, changed }: typeof report.Type,
) {
  const where = "Workspace " + workspace.name;
  if (command.action === "revoke" && changed)
    return `Revoked access for ${command.client} in ${where}.`;
  const [first] = grants;
  if (!first) {
    if (command.action === "list") return `No grants in ${where}.`;
    return `No grant for ${command.client} in ${where}. Only a developer should decide whether to grant access.`;
  }
  const title = command.action === "grant" ? grantTitle(where, first, changed) : where;
  const lines = grants.map(({ client, credential, grantedAt, lastUsedAt }) => {
    const status = `${client}  Granted ${grantedAt}  Credential ${credential}  Last successful tool call ${lastUsedAt ?? "Never"}`;
    if (credential === "ready") return status;
    const target = client + " --workspace=" + shellQuote(workspace.name);
    const cli = cliCommand(settings);
    return `${status}\nTo replace the credential, run these commands in order and reconnect.\n  ${cli} access revoke ${target}\n  ${cli} access grant ${target}`;
  });
  return [title, ...lines].join("\n");
}

const perform = Effect.fn(function* (
  settings: CliSettings,
  cwd: string,
  command: Exclude<ReturnType<typeof parse>, { action: "setup" }>,
) {
  const { name, ...operation } = command;
  const selection = yield* workspaceSelection(cwd, name);
  const result = yield* developerRequest(
    settings,
    accessPath,
    { ...operation, selection },
    WorkspaceFailure,
  ).pipe(Effect.mapError((error) => workspaceRecovery(error, settings)));
  if (command.action === "headers")
    return JSON.stringify((yield* Schema.decodeUnknownEffect(headers)(result)).headers);
  return describe(
    settings,
    command,
    yield* Schema.decodeUnknownEffect(report)(result).pipe(
      Effect.mapError(() => "Invalid access response from Friction."),
    ),
  );
});

export const accessCommand = Effect.fn(function* (
  settings: CliSettings,
  cwd: string,
  args: readonly string[],
  usage: string,
) {
  const command = yield* Effect.try({ try: () => parse(args), catch: () => usage });
  if (command.action === "setup") {
    if (settings.port === 0)
      return yield* Effect.fail(
        `Set ${settings.dev ? "FRICTION_DEV_PORT" : "FRICTION_PORT"} to the actual port printed by the server, then repeat setup.`,
      );
    const home = yield* Effect.try({
      try: codexHome,
      catch: () => "Cannot resolve CODEX_HOME. Check the directory and permissions.",
    });
    const prefix = home ? "CODEX_HOME=" + shellQuote(home) + " " : "";
    const skill = command.install
      ? yield* installSkill(settings.skillBundle, home)
      : `Optional — install or update the Investigation skill for all projects.\n  ${prefix}${cliCommand(settings)} setup codex --install-skill --client ${command.client}`;
    return setup(settings, command.client, home) + "\n\n" + skill;
  }
  const result = perform(settings, cwd, command);
  if (command.action === "headers") return yield* result.pipe(Effect.orElseSucceed(() => "{}"));
  return yield* result;
});
