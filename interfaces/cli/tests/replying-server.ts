import { once } from "node:events";
import { createServer } from "node:http";
import { json } from "node:stream/consumers";
import { Effect, Result } from "effect";
import { execute, type CliSettings } from "../index.ts";

export const workspace = "The developer's team";

async function openServer(replies: object[]) {
  const requests: unknown[] = [];
  const remaining = [...replies];
  const server = createServer((request, response) => {
    void json(request).then((body) => {
      requests.push(body);
      const reply = remaining.shift();
      if (reply && "failure" in reply) response.statusCode = 400;
      if (reply) response.end(JSON.stringify(reply));
      else response.destroy();
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Missing test port.");
  return {
    port: address.port,
    requests,
    [Symbol.asyncDispose]: () => server[Symbol.asyncDispose](),
  };
}

/** Runs a command against a server that gives these replies, then drops the connection. */
export async function run(command: string[], replies: object[], ...answers: string[]) {
  await using server = await openServer(replies);
  const settings: CliSettings = {
    port: server.port,
    dev: true,
    dataRoot: "/demo",
    variables: { port: "FRICTION_DEV_PORT", dataRoot: "FRICTION_DEV_DATA_DIR" },
    cliPath: "/app/cli.ts",
    devPath: "/app/dev.ts",
    skillBundle: "/app/skill",
    authorization: Effect.succeed("synthetic"),
    openInBrowser: () => Effect.void,
    start: () => Effect.die("unexpected server startup"),
  };
  const prompts: string[] = [];
  const remaining = [...answers];
  const result = await Effect.runPromise(
    execute(settings, "/project", [...command, "--workspace", workspace], (prompt) => {
      prompts.push(prompt);
      return Effect.succeed(remaining.shift() ?? "");
    }).pipe(Effect.result),
  );
  return {
    prompts,
    requests: server.requests,
    output: () => Result.getOrThrow(result),
    error: () => Result.getOrThrow(Result.flip(result)),
  };
}
