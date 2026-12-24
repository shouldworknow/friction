import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { execute, type CliSettings } from "@friction/cli";
import { developerAuthorization } from "../runtime/local/credentials.ts";
import { Effect } from "effect";

export const skillBundle = dirname(
  fileURLToPath(import.meta.resolve("@friction/skills/investigate")),
);

export function assembleCli(entrypoints: string) {
  function cliSettings(directory: string, port: number, dev: boolean): CliSettings {
    const dataRoot = dirname(directory);
    return {
      port,
      dev,
      dataRoot,
      skillBundle,
      cliPath: join(entrypoints, "cli.ts"),
      devPath: join(entrypoints, "dev.ts"),
      authorization: () => developerAuthorization(directory, port, dev),
      start: () =>
        Effect.promise(() => import("./server.ts")).pipe(
          Effect.flatMap(({ start }) => start(dataRoot, port, dev)),
        ),
    };
  }

  function executeCli(
    directory: string,
    args: readonly string[],
    cwd = process.cwd(),
    port = 4783,
    dev = false,
  ) {
    return execute(cliSettings(directory, port, dev), cwd, args);
  }

  return { cliSettings, executeCli };
}
