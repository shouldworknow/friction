import { Effect, Schema } from "effect";
import { cliCommand, shellQuote, type CliSettings } from "../commands.ts";
import { developerRequest } from "../developer-client.ts";
import { lines, type Output, text } from "../output.ts";
import { workspaceArgs, workspaceRecovery, workspaceSelection } from "../workspaces/client.ts";
import { Workspace, WorkspaceFailure } from "../workspaces/contract.ts";
import { accessPath, type AccessRequest, Client } from "./contract.ts";

const access = Schema.Literal("access");
const parseCommand = Schema.decodeUnknownSync(
  Schema.Union([
    Schema.Tuple([access, Schema.Literal("list")]),
    Schema.Tuple([access, Schema.Literals(["grant", "revoke", "status"]), Client]),
  ]),
);

function parse(args: readonly string[]) {
  const { positionals, name } = workspaceArgs(args);
  const [, action, client] = parseCommand(positionals);
  return { name, command: action === "list" ? { action } : { action, client } };
}

export function requestAccess(settings: CliSettings, request: AccessRequest) {
  return developerRequest(settings, accessPath, request, WorkspaceFailure).pipe(
    Effect.mapError((error) => workspaceRecovery(error, settings)),
  );
}

const Grant = Schema.Struct({
  client: Client,
  grantedAt: Schema.String,
  lastUsedAt: Schema.NullOr(Schema.String),
  credential: Schema.Literals(["ready", "missing", "invalid"]),
});
const Report = Schema.Struct({
  workspace: Workspace,
  grants: Schema.Array(Grant),
  changed: Schema.Boolean,
});

function describeGrant(settings: CliSettings, workspace: string, grant: typeof Grant.Type) {
  const { client, grantedAt, credential, lastUsedAt } = grant;
  const cli = cliCommand(settings);
  const target = `${client} --workspace=${shellQuote(workspace)}`;
  return lines([
    text`${client}  Granted ${grantedAt}  Credential ${credential}  Last successful tool call ${lastUsedAt ?? "Never"}`,
    credential !== "ready" &&
      lines([
        text`To replace the credential, run these commands in order and reconnect.`,
        text`  ${cli} access revoke ${target}`,
        text`  ${cli} access grant ${target}`,
      ]),
  ]);
}

function grantOutcome(where: Output, { client, credential }: typeof Grant.Type, changed: boolean) {
  if (credential !== "ready")
    return text`A grant exists for ${client} in ${where}, but its credential is ${credential}. Replace it to enable reads.`;
  return text`${client} ${changed ? "now" : "already"} has read access to all Sources in ${where}, including future imports.`;
}

function describe(
  settings: CliSettings,
  command: ReturnType<typeof parse>["command"],
  { workspace, grants, changed }: typeof Report.Type,
) {
  const where = text`Workspace ${workspace.name}`;
  if (command.action === "revoke" && changed)
    return text`Revoked access for ${command.client} in ${where}.`;

  const [grant] = grants;
  if (!grant)
    return command.action === "list"
      ? text`No grants in ${where}.`
      : text`No grant for ${command.client} in ${where}. Only a developer should decide whether to grant access.`;

  return lines([
    command.action === "grant" ? grantOutcome(where, grant, changed) : where,
    ...grants.map((each) => describeGrant(settings, workspace.name, each)),
  ]);
}

export const accessCommand = Effect.fn(function* (
  settings: CliSettings,
  cwd: string,
  args: readonly string[],
  usage: string,
) {
  const { name, command } = yield* Effect.try({ try: () => parse(args), catch: () => usage });
  const selection = yield* workspaceSelection(cwd, name);
  const response = yield* requestAccess(settings, { ...command, selection });
  const report = yield* Schema.decodeUnknownEffect(Report)(response).pipe(
    Effect.mapError(() => "Invalid access response from Friction."),
  );
  return describe(settings, command, report);
});
