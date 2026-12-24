import { sourcesCommand } from "./sources/client.ts";
import { importCommand } from "./import/client.ts";
import type { Ask } from "./terminal.ts";
import { accessCommand, isAccessCommand } from "./access/client.ts";
import { Effect } from "effect";
import { type Output, trustedLines } from "./output.ts";
import { shellQuote, type CliSettings } from "./commands.ts";
import { commandName, isWorkspaceCommand, workspaceCommand } from "./workspaces/client.ts";

export type { CliSettings } from "./commands.ts";

export function help(cliPath: string) {
  return trustedLines(`Usage: vp run friction [--dev] <command> from the Friction checkout
From another project, use
  ${shellQuote(process.execPath)} ${shellQuote(cliPath)} [--dev] <command>

  serve                                   Run the installed server until Ctrl-C
  init                                    Initialize the current project's Workspace
  workspace current [--workspace <name>]  Show the selected Workspace
  workspace create <name>                 Create an unlinked Workspace
  workspace list                          List local Workspaces
  workspace link <name>                   Set this project's default Workspace

Sources
  import codex <session-id|path> [--workspace <name>]  Review and save masked Records
  sources list [--workspace <name>]                    List imported Sources
  sources show <source-id|record-ref> [--workspace <name>]  Inspect a Source or one Record
  sources remove <source-id> [--workspace <name>]      Remove a Source and its Records

MCP access and setup
  setup codex [--client <name>] [--install-skill]  Print Codex configuration and optionally install the Investigation skill
  access grant <client> [--workspace <name>]     Allow reads of all current and future Sources
  access revoke <client> [--workspace <name>]    End access for this client
  access list [--workspace <name>]               Show grants and last use
  access status <client> [--workspace <name>]    Check a grant and its credential
  mcp headers [--client <name>] [--workspace <name>]  Supply private headers to MCP (default codex)

Start the development server with vp run dev from the Friction checkout. Use --dev for its CLI commands.`);
}

const command = Effect.fn(function* (
  settings: CliSettings,
  cwd: string,
  args: readonly string[],
  ask?: Ask,
) {
  const usage = help(settings.cliPath);
  const [action] = args;
  if (action === "serve" && args.length === 1) {
    const { url, stopped } = yield* settings.start();
    console.log(`Friction is listening at ${url.href}`);
    return yield* stopped;
  }
  const name = commandName(args);
  if (name === "sources") return yield* sourcesCommand(settings, cwd, args, usage, ask);
  if (name === "import") return yield* importCommand(settings, cwd, args, usage, ask);
  if (isAccessCommand(args)) return trustedLines(yield* accessCommand(settings, cwd, args, usage));
  if (isWorkspaceCommand(action)) return yield* workspaceCommand(settings, cwd, args, usage);
  return yield* Effect.fail(usage);
});

export function execute(
  settings: CliSettings,
  cwd: string,
  args: readonly string[],
  ask?: Ask,
): Effect.Effect<Output, Output> {
  return Effect.scoped(command(settings, cwd, args, ask)).pipe(
    Effect.mapError((error) =>
      trustedLines(
        typeof error === "string"
          ? error
          : "Could not access the local Workspace. Check the database and retry.",
      ),
    ),
  );
}
