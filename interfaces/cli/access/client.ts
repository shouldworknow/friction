import { ClientName } from "@friction/access/core";
import { Effect, Match, Schema } from "effect";
import { cliCommand, shellQuote, type CliSettings } from "../commands.ts";
import { developerRequest, readResponse } from "../developer-client.ts";
import { lines, type Output, text } from "../output.ts";
import { workspaceArgs, workspaceFailures, workspaceSelection } from "../workspaces/client.ts";
import { AccessFailure, accessPath, type AccessRequest, type Grant, Report } from "./contract.ts";
import { chooseAction, noMore, readArguments, required, UsageError, type Usage } from "../usage.ts";

export const accessUsage: Usage = [
  ["access grant <client> [--workspace <name>]", "Allow reads of all current and future Sources"],
  ["access revoke <client> [--workspace <name>]", "End access for this client"],
  ["access list [--workspace <name>]", "Show grants and last use"],
  ["access status <client> [--workspace <name>]", "Check a grant and its credential"],
];

export function clientName(given: string) {
  const valid: boolean = Schema.is(ClientName)(given);
  if (valid) return given;
  throw new UsageError(
    `Invalid client name "${given}". Use up to 63 letters, digits, dots, hyphens or underscores, starting with a letter or digit.`,
  );
}

function parse(args: readonly string[]) {
  const { positionals, name } = workspaceArgs(args);
  const [, given, client, ...extra] = positionals;
  const action = chooseAction("access", given, ["grant", "revoke", "list", "status"]);
  const command = `access ${action}`;
  if (action === "list") {
    noMore(command, positionals.slice(2));
    return { name, command: { action } };
  }
  noMore(command, extra);
  return {
    name,
    command: { action, client: clientName(required(command, client, "a client name")) },
  };
}

export function requestAccess(settings: CliSettings, request: AccessRequest) {
  return developerRequest(settings, accessPath, request, {
    failure: AccessFailure,
    explain: Match.valueTags({
      ...workspaceFailures(settings),
      CredentialNotRemoved: () => "Access revoked. Could not remove the obsolete credential file.",
      CredentialNotStored: () =>
        "Could not store a private credential. Check the Friction data directory.",
    }),
  });
}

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
) {
  const { name, command } = yield* readArguments(accessUsage, () => parse(args));
  const selection = yield* workspaceSelection(cwd, name);
  const response = yield* requestAccess(settings, { ...command, selection });
  const report = yield* readResponse(Report, response);
  return describe(settings, command, report);
});
