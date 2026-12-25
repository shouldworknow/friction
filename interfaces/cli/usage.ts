import { Effect } from "effect";
import { lines, sections, text } from "./output.ts";

/** How to write each form of a command, and what it does. */
export type Usage = readonly (readonly [syntax: string, summary: string])[];

/** A mistake in what the developer typed, told in one line. */
export class UsageError extends Error {}

export function usageRows(usage: Usage) {
  const width = Math.max(...usage.map(([syntax]) => syntax.length));
  return lines(usage.map(([syntax, summary]) => text`  ${syntax.padEnd(width)}  ${summary}`));
}

export function showUsage(usage: Usage) {
  return lines([text`Usage`, usageRows(usage)]);
}

/** Reads a command's arguments, or names the mistake above the usage of that command. */
export function readArguments<A>(usage: Usage, read: () => A) {
  return Effect.try({
    try: read,
    catch: (error) =>
      sections([
        text`${error instanceof UsageError ? error.message : "Invalid arguments."}`,
        showUsage(usage),
      ]),
  });
}

const either = new Intl.ListFormat("en-GB", { type: "disjunction" });

export function choose<const Choice extends string>(
  kind: string,
  given: string,
  choices: readonly Choice[],
) {
  const chosen = choices.find((choice) => choice === given);
  if (chosen) return chosen;
  throw new UsageError(`Unknown ${kind} "${given}". Use ${either.format(choices)}.`);
}

/** The second word of a command such as `sources list`. */
export function chooseAction<const Action extends string>(
  command: string,
  given: string | undefined,
  actions: readonly Action[],
) {
  if (!given) throw new UsageError(`${command} needs a command: ${either.format(actions)}.`);
  return choose(`${command} command`, given, actions);
}

export function required(command: string, value: string | undefined, what: string) {
  if (value) return value;
  throw new UsageError(`${command} needs ${what}.`);
}

/** Refuses more arguments than a command takes. One that takes a value may have lost its quotes. */
export function noMore(command: string, [extra]: readonly string[], takesValue = false) {
  if (extra === undefined) return;
  const hint = takesValue ? " Quote a value that contains spaces." : "";
  throw new UsageError(`Unexpected argument "${extra}" for ${command}.${hint}`);
}
