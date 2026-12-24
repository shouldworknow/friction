import { NodeRuntime } from "@effect/platform-node";
import { Effect } from "effect";
import { help } from "@friction/cli";
import { assembleCli } from "../assembly/cli.ts";
import { localSettings } from "../runtime/local/settings.ts";

export const { executeCli } = assembleCli(import.meta.dirname);

export function commandLine(argv: readonly string[], developmentServer = false) {
  if (developmentServer) {
    return argv.length
      ? Effect.fail(
          "Run vp run dev without arguments. Use vp run friction --dev for Workspace commands.",
        )
      : configuredCommand(["serve"], true);
  }
  const dev = argv[0] === "--dev";
  const args = dev ? argv.slice(1) : argv;
  if (!args[0] || ["help", "--help"].includes(args[0]))
    return Effect.succeed(help(import.meta.filename));
  if (dev && args[0] === "serve") {
    return Effect.fail(
      "Run vp run dev from the Friction checkout to start the development server.",
    );
  }
  return configuredCommand(args, dev);
}

const configuredCommand = Effect.fn(function* (args: readonly string[], dev: boolean) {
  const { directory, port } = yield* Effect.try({
    try: () => localSettings(dev),
    catch: (error) => String(error),
  });
  return yield* executeCli(directory, args, process.cwd(), port, dev);
});

export function runCli(developmentServer = false) {
  process.on("SIGHUP", () => process.kill(process.pid, "SIGTERM"));
  NodeRuntime.runMain(
    commandLine(process.argv.slice(2), developmentServer).pipe(
      Effect.tap((result) => Effect.sync(() => console.log(result))),
      // runMain exits on failure. Wait for piped disclosure warnings to drain.
      Effect.tapError((message) =>
        Effect.callback<void>((resume) => {
          process.stderr.write(message + "\n", () => resume(Effect.void));
        }),
      ),
    ),
    { disableErrorReporting: true },
  );
}

if (import.meta.main) runCli();
