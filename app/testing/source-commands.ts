import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { HomeVariables } from "@friction/agent-home";
import { execute } from "@friction/cli";
import { requestSources } from "@friction/cli/testing";
import { Effect } from "effect";
import { runtime } from "./mcp.ts";
import { save } from "./sessions.ts";

export async function openCli() {
  await using setup = new AsyncDisposableStack();
  const data = setup.use(mkdtempDisposableSync(join(tmpdir(), "friction-commands-")));
  const server = setup.use(await runtime(data.path, true));
  const opened = setup.move();
  const { settings } = server;

  function createDirectory() {
    const directory = join(data.path, randomUUID());
    mkdirSync(directory);
    const cli = (...args: string[]) => Effect.runPromise(execute(settings, directory, args));
    return { directory, cli };
  }

  async function createProject() {
    const { directory, cli } = createDirectory();
    const workspace = randomUUID();
    await cli("workspace", "create", workspace);
    await cli("workspace", "link", workspace);
    const transcriptPath = join(directory, "session.jsonl");

    return {
      directory,
      workspace,
      transcriptPath,
      cli,
      /** Runs a command in a terminal that chose these agent homes. The server has the process's. */
      cliWithHomes: (homes: typeof HomeVariables.Service, ...args: string[]) =>
        Effect.runPromise(
          Effect.provideService(execute(settings, directory, args), HomeVariables, homes),
        ),
      importSession: (transcript: string) => save(server, transcriptPath, transcript, workspace),
      answering: (answer: (prompt: string) => string | Promise<string>, ...args: string[]) =>
        Effect.runPromise(
          execute(settings, directory, args, (prompt) =>
            Effect.promise(async () => answer(prompt)),
          ),
        ),
    };
  }

  return {
    settings,
    createDirectory,
    createProject,
    request: (body: Parameters<typeof requestSources>[1]) =>
      Effect.runPromise(requestSources(settings, body)),
    [Symbol.asyncDispose]: () => opened.disposeAsync(),
  };
}
