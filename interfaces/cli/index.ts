import { sourcesCommand, sourcesUsage } from "./sources/client.ts";
import { importCommand, importUsage } from "./import/client.ts";
import { recordsCommand, recordsUsage } from "./records/client.ts";
import { analyzeCommand, analyzeUsage } from "./analyze/client.ts";
import { investigationsCommand, investigationsUsage } from "./investigations/client.ts";
import type { Ask } from "./terminal.ts";
import { accessCommand, accessUsage } from "./access/client.ts";
import { openCommand, openUsage } from "./open/client.ts";
import { headersCommand, headersUsage } from "./access/headers.ts";
import { setupCommand, setupUsage } from "./setup/setup.ts";
import { Effect, type Scope } from "effect";
import { lines, type Output, sections, text, trustedLines } from "./output.ts";
import { cliCommand, parseOptions, shellQuote, type CliSettings } from "./commands.ts";
import { noMore, readArguments, showUsage, usageRows, type Usage } from "./usage.ts";
import { workspaceCommand, workspaceUsage } from "./workspaces/client.ts";

export type { CliSettings } from "./commands.ts";

const serveUsage: Usage = [["serve", "Run the installed server until Ctrl-C"]];

const usages = new Map([
  ["serve", serveUsage],
  ["open", openUsage],
  ["init", workspaceUsage],
  ["workspace", workspaceUsage],
  ["import", importUsage],
  ["sources", sourcesUsage],
  ["records", recordsUsage],
  ["analyze", analyzeUsage],
  ["investigations", investigationsUsage],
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
    usageRows([...serveUsage, ...openUsage, ...workspaceUsage]),
    lines([text`Sources`, usageRows([...importUsage, ...sourcesUsage, ...recordsUsage])]),
    lines([text`Investigations`, usageRows([...analyzeUsage, ...investigationsUsage])]),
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
  const running = { ...settings, port: Number(url.port || 80) };
  console.log(
    lines([
      text`Friction is listening at ${url.href}`,
      text`To open it in your browser, run`,
      text`  ${cliCommand(running)} open`,
    ]),
  );
  return yield* stopped;
});

function unknownCommand(name: string, cliPath: string) {
  return sections([
    text`${name ? `Unknown command "${name}".` : "Missing command."}`,
    help(cliPath),
  ]);
}

type Run = (
  settings: CliSettings,
  cwd: string,
  args: readonly string[],
  ask?: Ask,
) => Effect.Effect<Output, unknown, Scope.Scope>;

const commands = new Map<string, Run>([
  ["serve", (settings, _cwd, args) => serve(settings, args)],
  ["open", (settings, _cwd, args) => openCommand(settings, args)],
  ["init", workspaceCommand],
  ["workspace", workspaceCommand],
  ["sources", sourcesCommand],
  ["records", recordsCommand],
  ["import", importCommand],
  ["analyze", analyzeCommand],
  ["investigations", investigationsCommand],
  ["access", accessCommand],
  ["setup", (settings, _cwd, args) => setupCommand(settings, args)],
  ["mcp", headersCommand],
]);

const command: Run = (settings, cwd, args, ask) => {
  const name = commandName(args);
  const run = commands.get(name);
  return run ? run(settings, cwd, args, ask) : Effect.fail(unknownCommand(name, settings.cliPath));
};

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
