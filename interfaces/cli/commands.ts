import { parseArgs, type ParseArgsOptionsConfig } from "node:util";
import type { Effect, Scope } from "effect";
import { lines, text } from "./output.ts";
import { UsageError } from "./usage.ts";

export interface CliSettings {
  port: number;
  dev: boolean;
  dataRoot: string;
  /** The environment variables that choose the port and the data directory. */
  variables: { port: string; dataRoot: string };
  cliPath: string;
  devPath: string;
  skillBundle: string;
  /** Reads the developer credential for each request. Nothing when no server runs. */
  authorization: Effect.Effect<string | undefined, string>;
  /** Shows a link that lets a browser in, without revealing it to other users. */
  openInBrowser: (link: string) => Effect.Effect<void>;
  start: () => Effect.Effect<
    { url: URL; stopped: Effect.Effect<never, string> },
    unknown,
    Scope.Scope
  >;
}

// parseArgs explains a mistake for someone writing the options, not for someone typing them.
function explainOption(error: unknown) {
  if (!(error instanceof Error) || !("code" in error)) return "Invalid options.";
  const [, option = "an option"] = /'(-[^' ]*)/.exec(error.message) ?? [];
  if (error.code === "ERR_PARSE_ARGS_UNKNOWN_OPTION")
    return `Unknown option ${option}.${option === "--dev" ? " Put --dev before the command." : ""}`;
  if (error.code !== "ERR_PARSE_ARGS_INVALID_OPTION_VALUE") return "Invalid options.";
  return error.message.includes("does not take")
    ? `${option} takes no value.`
    : `Missing value for ${option}.`;
}

function readOptions<const Options extends ParseArgsOptionsConfig>(
  args: readonly string[],
  options: Options,
) {
  try {
    return parseArgs({ args: [...args], options, allowPositionals: true, tokens: true });
  } catch (error) {
    throw new UsageError(explainOption(error));
  }
}

// On its own, parseArgs keeps the last value of a repeated option.
export function parseOptions<const Options extends ParseArgsOptionsConfig>(
  args: readonly string[],
  options: Options,
) {
  const { positionals, values, tokens } = readOptions(args, options);
  const given = new Set<string>();
  for (const token of tokens) {
    if (token.kind !== "option") continue;
    if (given.has(token.name)) throw new UsageError(`Repeated option --${token.name}.`);
    if (token.value === "") throw new UsageError(`Missing value for --${token.name}.`);
    given.add(token.name);
  }
  return { positionals, values };
}

export function shellQuote(value: string) {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

// Keep the project as the working directory. Pin the instance even if a
// developer pastes a command into another terminal with different defaults.
function invocation(settings: CliSettings, script: string) {
  const { variables, port, dataRoot } = settings;
  return [
    `${variables.port}=${port}`,
    `${variables.dataRoot}=${shellQuote(dataRoot)}`,
    shellQuote(process.execPath),
    shellQuote(script),
  ].join(" ");
}

export function cliCommand(settings: CliSettings) {
  return `${invocation(settings, settings.cliPath)}${settings.dev ? " --dev" : ""}`;
}

export function serverCommand(settings: CliSettings) {
  return settings.dev ? invocation(settings, settings.devPath) : `${cliCommand(settings)} serve`;
}

export function uncertainChange(settings: CliSettings, workspace: string) {
  return lines([
    text`The change may have completed. Check the Workspace before retrying.`,
    text`  ${cliCommand(settings)} sources list --workspace=${shellQuote(workspace)}`,
  ]);
}
