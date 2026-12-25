import { sourcesCommand, sourcesUsage } from "./sources/client.ts";
import { importCommand, importUsage } from "./import/client.ts";
import { recordsCommand, recordsUsage } from "./records/client.ts";
import type { Ask } from "./terminal.ts";
import { accessCommand, accessUsage } from "./access/client.ts";
import { headersCommand, headersUsage } from "./access/headers.ts";
import { setupCommand, setupUsage } from "./setup/setup.ts";
import { Effect } from "effect";
import { lines, type Output, sections, text, trustedLines } from "./output.ts";
import { parseOptions, shellQuote, type CliSettings } from "./commands.ts";
import { noMore, readArguments, showUsage, usageRows, type Usage } from "./usage.ts";
import { workspaceCommand, workspaceUsage } from "./workspaces/client.ts";

export type { CliSettings } from "./commands.ts";

const serveUsage: Usage = [["serve", "Run the installed server until Ctrl-C"]];

const usages = new Map([
  ["serve", serveUsage],
  ["init", workspaceUsage],
  ["workspace", workspaceUsage],
  ["import", importUsage],
  ["sources", sourcesUsage],
  ["records", recordsUsage],
  ["setup", setupUsage],
  ["access", accessUsage],
  ["mcp", headersUsage],
]);

function help(cliPath: string) {
  return sections([
    lines([
      text`Usage: vp run friction [--dev] <command> from the Friction checkout`,
      text`From another project, use`,
      text`  ${shellQuote(process.execPath)} ${shellQuote(cliPath)} [--dev] <command>`,
    ]),
    usageRows([...serveUsage, ...workspaceUsage]),
    lines([text`Sources`, usageRows([...importUsage, ...sourcesUsage, ...recordsUsage])]),
    lines([
      text`MCP access and setup`,
      usageRows([...setupUsage, ...accessUsage, ...headersUsage]),
    ]),
    lines([
      text`Add --help to a command to see only its usage.`,
      text`Start the development server with vp run dev from the Friction checkout. Use --dev for its CLI commands.`,
    ]),
  ]);
}

// --workspace can also come before the command.
function commandName(args: readonly string[]) {
  const [first = "", second = "", third = ""] = args;
  if (first === "--workspace") return third;
  return first.startsWith("--workspace=") ? second : first;
}

/** The usage these arguments ask for, if they ask for any. It needs no settings and no server. */
export function requestedHelp(cliPath: string, args: readonly string[]) {
  const [first, topic = ""] = args;
  const asked = first === "help" || args.some((arg) => arg === "--help" || arg === "-h");
  if (first !== undefined && !asked) return undefined;
  const usage = usages.get(first === "help" ? topic : commandName(args));
  return usage ? showUsage(usage) : help(cliPath);
}

const serve = Effect.fn(function* (settings: CliSettings, args: readonly string[]) {
  yield* readArguments(serveUsage, () =>
    noMore("serve", parseOptions(args, {}).positionals.slice(1)),
  );
  const { url, stopped } = yield* settings.start();
  console.log(`Friction is listening at ${url.href}`);
  return yield* stopped;
});

function unknownCommand(name: string, cliPath: string) {
  return sections([
    text`${name ? `Unknown command "${name}".` : "Missing command."}`,
    help(cliPath),
  ]);
}

const command = Effect.fn(function* (
  settings: CliSettings,
  cwd: string,
  args: readonly string[],
  ask?: Ask,
) {
  const name = commandName(args);
  switch (name) {
    case "serve":
      return yield* serve(settings, args);
    case "init":
    case "workspace":
      return yield* workspaceCommand(settings, cwd, args);
    case "sources":
      return yield* sourcesCommand(settings, cwd, args, ask);
    case "records":
      return yield* recordsCommand(settings, cwd, args, ask);
    case "import":
      return yield* importCommand(settings, cwd, args, ask);
    case "access":
      return yield* accessCommand(settings, cwd, args);
    case "setup":
      return yield* setupCommand(settings, args);
    case "mcp":
      return yield* headersCommand(settings, cwd, args);
    default:
      return yield* Effect.fail(unknownCommand(name, settings.cliPath));
  }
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
