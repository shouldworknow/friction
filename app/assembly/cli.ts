import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { execute, type CliSettings } from "@friction/cli";
import { developerAuthorization } from "../runtime/local/credentials.ts";
import { openInBrowser } from "../runtime/local/browser.ts";
import { variablesFor } from "../runtime/local/environment.ts";
import { Effect } from "effect";

export const skillBundle = dirname(
  fileURLToPath(import.meta.resolve("@friction/skills/investigate")),
);

export function assembleCli(entrypoints: string, openLink = openInBrowser) {
  function cliSettings(dataRoot: string, port: number, dev: boolean): CliSettings {
    return {
      port,
      dev,
      dataRoot,
      variables: variablesFor(dev),
      skillBundle,
      cliPath: join(entrypoints, "cli.ts"),
      devPath: join(entrypoints, "dev.ts"),
      authorization: developerAuthorization(dataRoot, port, dev),
      openInBrowser: openLink(dataRoot),
      start: () =>
        Effect.promise(() => import("./server.ts")).pipe(
          Effect.flatMap(({ start }) => start(dataRoot, port, dev)),
          Effect.tap(({ prepareImports }) => Effect.forkScoped(prepareImports)),
        ),
    };
  }

  function executeCli(
    dataRoot: string,
    args: readonly string[],
    cwd = process.cwd(),
    port = 4783,
    dev = false,
  ) {
    return execute(cliSettings(dataRoot, port, dev), cwd, args);
  }

  return { cliSettings, executeCli };
}
