import type {
  InvalidWorkspaceName,
  WorkspaceNameTaken,
  WorkspaceUnknown,
} from "@friction/workspaces/core";
import { Effect, Match, Schema } from "effect";
import { cliCommand, parseOptions, type CliSettings } from "../commands.ts";
import { developerRequest, readResponse } from "../developer-client.ts";
import { lines, text } from "../output.ts";
import {
  Workspace,
  WorkspaceFailure,
  Workspaces,
  workspacesPath,
  type WorkspacesRequest,
} from "./contract.ts";
import { identifyProject } from "./project.ts";

const workspace = Schema.Literal("workspace");
const parseCommand = Schema.decodeUnknownSync(
  Schema.Union([
    Schema.Tuple([Schema.Literal("init")]),
    Schema.Tuple([workspace, Schema.Literals(["list", "current"])]),
    Schema.Tuple([workspace, Schema.Literals(["create", "link"]), Schema.NonEmptyString]),
  ]),
);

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
  const { positionals, name } = workspaceArgs(args);
  const command = parseCommand(positionals);
  if (name && command[1] !== "current")
    throw new Error("Only workspace current accepts an override.");
  return { command, override: name };
}

function requestFor(
  cwd: string,
  { command, override }: ReturnType<typeof parse>,
): WorkspacesRequest {
  const [, action, target] = command;
  if (action === "list") return { action };
  if (action === "create") return { action, name: target };
  if (override !== undefined) return { action: "select", name: override };
  const { projectKey, name } = identifyProject(cwd);
  if (action === "link") return { action, projectKey, name: target };
  if (action === "current") return { action: "resolve", projectKey };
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
  usage: string,
) {
  const command = yield* Effect.try({ try: () => parse(args), catch: () => usage });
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
