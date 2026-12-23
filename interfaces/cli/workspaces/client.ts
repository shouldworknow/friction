import { parseArgs } from "node:util";
import type { Workspace } from "@friction/workspaces";
import { Effect, Schema } from "effect";
import { cliCommand, type CliSettings } from "../commands.ts";
import { developerRequest } from "../developer-client.ts";
import { type Operation, path, Workspaces } from "./contract.ts";
import { identifyProject } from "./project.ts";

function describe(workspace: Workspace) {
  return workspace.name + "\t" + workspace.id;
}

export function isWorkspaceCommand(action = "") {
  return (
    action === "init" ||
    action === "workspace" ||
    action === "--workspace" ||
    action.startsWith("--workspace=")
  );
}

const workspace = Schema.Literal("workspace");
const parseCommand = Schema.decodeUnknownSync(
  Schema.Union([
    Schema.Tuple([Schema.Literal("init")]),
    Schema.Tuple([workspace, Schema.Literals(["list", "current"])]),
    Schema.Tuple([workspace, Schema.Literals(["create", "link"]), Schema.NonEmptyString]),
  ]),
);

function workspaceArgs(args: readonly string[]) {
  const { positionals, values } = parseArgs({
    args: [...args],
    allowPositionals: true,
    options: { workspace: { type: "string", multiple: true } },
  });
  const name = values.workspace?.[0];
  if (values.workspace && (!name || values.workspace.length !== 1))
    throw new Error("Expected one Workspace name.");
  return { positionals, name };
}

function parse(args: readonly string[]) {
  const { positionals, name } = workspaceArgs(args);
  const command = parseCommand(positionals);
  if (name && command[1] !== "current")
    throw new Error("Only workspace current accepts an override.");
  return { command, override: name };
}

function operation(cwd: string, { command, override }: ReturnType<typeof parse>): Operation {
  const [, action, target] = command;
  if (action === "list") return { action };
  if (action === "create") return { action, name: target };
  if (override !== undefined) return { action: "select", name: override };
  const { projectKey, name } = identifyProject(cwd);
  if (action === "link") return { action, projectKey, name: target };
  if (action === "current") return { action: "resolve", projectKey };
  return { action: "initialize", projectKey, name };
}

export const workspaceCommand = Effect.fn(function* (
  settings: CliSettings,
  cwd: string,
  args: readonly string[],
  usage: string,
) {
  const selection = yield* Effect.try({ try: () => parse(args), catch: () => usage });
  const body = yield* Effect.try({
    try: () => operation(cwd, selection),
    catch: () => "Could not identify the current project. Check Git and the current directory.",
  });
  const response = yield* developerRequest(settings, path, body);
  const result = yield* Schema.decodeUnknownEffect(Workspaces)(response);
  return (
    result.map(describe).join("\n") ||
    `No Workspaces. To create one in this project, run\n  ${cliCommand(settings)} init`
  );
});
