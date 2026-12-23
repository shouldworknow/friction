import { Effect } from "effect";
import { shellQuote, type CliSettings } from "./commands.ts";
import { isWorkspaceCommand, workspaceCommand } from "./workspaces/client.ts";

export type { CliSettings } from "./commands.ts";

export function help(cliPath: string) {
  return `Usage: vp run friction [--dev] <command> from the Friction checkout
From another project, use
  ${shellQuote(process.execPath)} ${shellQuote(cliPath)} [--dev] <command>

  serve                                   Run the installed server until Ctrl-C
  init                                    Initialize the current project's Workspace
  workspace current [--workspace <name>]  Show the selected Workspace
  workspace create <name>                 Create an unlinked Workspace
  workspace list                          List local Workspaces
  workspace link <name>                   Set this project's default Workspace

Start the development server with vp run dev from the Friction checkout. Use --dev for its CLI commands.`;
}

const command = Effect.fn(function* (settings: CliSettings, cwd: string, args: readonly string[]) {
  const usage = help(settings.cliPath);
  const [action] = args;
  if (action === "serve" && args.length === 1) {
    const { url, stopped } = yield* settings.start();
    console.log("Friction is listening at " + url.href);
    return yield* stopped;
  }
  if (isWorkspaceCommand(action)) return yield* workspaceCommand(settings, cwd, args, usage);
  return yield* Effect.fail(usage);
});

export function execute(settings: CliSettings, cwd: string, args: readonly string[]) {
  return Effect.scoped(command(settings, cwd, args)).pipe(
    Effect.mapError((error) =>
      typeof error === "string"
        ? error
        : "Could not access the local Workspace. Check the database and retry.",
    ),
  );
}
