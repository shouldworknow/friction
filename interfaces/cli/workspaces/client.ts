import type {
  InvalidWorkspaceName,
  WorkspaceNameTaken,
  WorkspaceUnknown,
} from "@friction/workspaces/core";
import { Effect, Match } from "effect";
import { cliCommand, parseOptions, type CliSettings } from "../commands.ts";
import { developerRequest, readResponse } from "../developer-client.ts";
import { lines, text } from "../output.ts";
import { chooseAction, noMore, readArguments, required, UsageError, type Usage } from "../usage.ts";
import {
  Workspace,
  WorkspaceFailure,
  Workspaces,
  workspacesPath,
  type WorkspacesRequest,
} from "./contract.ts";
import { identifyProject } from "./project.ts";

export const workspaceUsage: Usage = [
  ["init", "Initialize the current project's Workspace"],
  ["workspace current [--workspace <name>]", "Show the selected Workspace"],
  ["workspace create <name>", "Create an unlinked Workspace"],
  ["workspace list", "List local Workspaces"],
  ["workspace link <name>", "Set this project's default Workspace"],
];
const actions = ["list", "current", "create", "link"] as const;

export function workspaceArgs(args: readonly string[]) {
  const { positionals, values } = parseOptions(args, { workspace: { type: "string" } });
  return { positionals, name: values.workspace };
}

const unknownProject = () =>
  "Could not identify the current project. Check Git and the current directory.";

export function workspaceSelection(cwd: string, name: string | undefined) {
  return Effect.try({
    try: () => (name ? { name } : { projectKey: identifyProject(cwd).projectKey }),
    catch: unknownProject,
  });
}

function parse(args: readonly string[]) {
  const { positionals, name: override } = workspaceArgs(args);
  const [first, given, name, ...extra] = positionals;
  const action = first === "init" ? first : chooseAction("workspace", given, actions);
  const command = action === "init" ? action : `workspace ${action}`;
  // Only a lookup can name another Workspace. The rest act on this project or the whole list.
  if (override !== undefined && action !== "current")
    throw new UsageError(`${command} doesn't accept --workspace.`);

  if (action === "create" || action === "link") {
    noMore(command, extra, true);
    return { action, name: required(command, name, "a name") };
  }
  noMore(command, positionals.slice(action === "init" ? 1 : 2));
  return { action, override };
}

function requestFor(cwd: string, command: ReturnType<typeof parse>): WorkspacesRequest {
  if (command.action === "list") return { action: "list" };
  if (command.action === "create") return { action: "create", name: command.name };
  if (command.action === "current" && command.override !== undefined)
    return { action: "select", name: command.override };
  const { projectKey, name } = identifyProject(cwd);
  if (command.action === "link") return { action: "link", projectKey, name: command.name };
  if (command.action === "current") return { action: "resolve", projectKey };
  return { action: "initialize", projectKey, name };
}

/** Explains the failures that any request for a Workspace can have. */
export function workspaceFailures(settings: CliSettings) {
  const cli = cliCommand(settings);
  return {
    InvalidWorkspaceName: ({ maxLength }: InvalidWorkspaceName) =>
      text`Use a Workspace name of 1–${maxLength} characters without control characters or a leading hyphen.`,
    ProjectUnlinked: () =>
      lines([
        text`No Workspace linked to this project. Create one here`,
        text`  ${cli} init`,
        text`or link an existing Workspace`,
        text`  ${cli} workspace link <name>`,
      ]),
    WorkspaceNameTaken: ({ name }: WorkspaceNameTaken) => text`Workspace "${name}" already exists.`,
    WorkspaceUnknown: ({ name }: WorkspaceUnknown) =>
      lines([
        text`Unknown Workspace "${name}". To see available Workspaces, run`,
        text`  ${cli} workspace list`,
      ]),
  };
}

function describe({ name, id }: typeof Workspace.Type) {
  return text`${name}\t${id}`;
}

function list(workspaces: typeof Workspaces.Type, settings: CliSettings) {
  if (workspaces.length) return lines(workspaces.map(describe));
  return lines([
    text`No Workspaces. To create one in this project, run`,
    text`  ${cliCommand(settings)} init`,
  ]);
}

export const workspaceCommand = Effect.fn(function* (
  settings: CliSettings,
  cwd: string,
  args: readonly string[],
) {
  const command = yield* readArguments(workspaceUsage, () => parse(args));
  const request = yield* Effect.try({
    try: () => requestFor(cwd, command),
    catch: unknownProject,
  });
  const response = yield* developerRequest(settings, workspacesPath, request, {
    failure: WorkspaceFailure,
    explain: Match.valueTags(workspaceFailures(settings)),
  });
  if (request.action === "list") return list(yield* readResponse(Workspaces, response), settings);
  return describe(yield* readResponse(Workspace, response));
});
