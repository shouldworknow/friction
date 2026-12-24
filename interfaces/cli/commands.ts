import type { Effect, Scope } from "effect";

export interface CliSettings {
  port: number;
  dev: boolean;
  dataRoot: string;
  cliPath: string;
  devPath: string;
  skillBundle: string;
  authorization: () => string;
  start: () => Effect.Effect<
    { url: URL; stopped: Effect.Effect<never, string> },
    unknown,
    Scope.Scope
  >;
}

export function shellQuote(value: string) {
  return "'" + value.replaceAll("'", "'\\''") + "'";
}

// Keep the project as the working directory. Pin the instance even if a
// developer pastes a command into another terminal with different defaults.
function invocation(settings: CliSettings, script: string) {
  const prefix = settings.dev ? "FRICTION_DEV_" : "FRICTION_";
  return [
    prefix + "PORT=" + settings.port,
    prefix + "DATA_DIR=" + shellQuote(settings.dataRoot),
    shellQuote(process.execPath),
    shellQuote(script),
  ].join(" ");
}

export function cliCommand(settings: CliSettings) {
  return invocation(settings, settings.cliPath) + (settings.dev ? " --dev" : "");
}

export function serverCommand(settings: CliSettings) {
  return settings.dev ? invocation(settings, settings.devPath) : cliCommand(settings) + " serve";
}

export function uncertainChange(settings: CliSettings, workspace: string) {
  return `The change may have completed. Check the Workspace before retrying.\n  ${cliCommand(settings)} sources list --workspace=${shellQuote(workspace)}`;
}
