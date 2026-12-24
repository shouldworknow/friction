import { request, type IncomingMessage } from "node:http";
import { Effect, Schema } from "effect";
import { serverCommand, type CliSettings } from "./commands.ts";

// Never send the developer bearer or Workspace data through an environment proxy.
// node:http also leaves redirects to the caller. Only accept the local API response.
function post(settings: CliSettings, path: string, body: object, timeoutMs: number) {
  const { port } = settings;
  return new Promise<IncomingMessage>((resolve, reject) => {
    const call = request(
      {
        hostname: "127.0.0.1",
        port,
        path,
        method: "POST",
        agent: false,
        headers: {
          host: `127.0.0.1:${port}`,
          authorization: settings.authorization(),
          "content-type": "application/json",
        },
        signal: AbortSignal.timeout(timeoutMs),
      },
      resolve,
    );
    call.on("error", reject);
    call.end(JSON.stringify(body));
  });
}

async function readJson(response: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of response) {
    if (!Buffer.isBuffer(chunk)) throw new Error("Invalid response.");
    size += chunk.length;
    if (size > 8 * 1024 * 1024) throw new Error("Response too large.");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

export const developerRequest = Effect.fn(function* <E>(
  settings: CliSettings,
  path: `/api/${string}`,
  body: object,
  failure: Schema.Decoder<E>,
  {
    timeoutMs = 10_000,
    unavailable,
  }: { timeoutMs?: number; unavailable?: string | undefined } = {},
) {
  const result = yield* Effect.tryPromise({
    try: async () => {
      const response = await post(settings, path, body, timeoutMs);
      if (response.statusCode === 401) {
        response.destroy();
        return {
          error: "Friction rejected the developer credential. Check the port and data directory.",
        };
      }
      if (
        response.statusCode !== 200 &&
        response.statusCode !== 400 &&
        response.statusCode !== 500
      ) {
        response.destroy();
        throw new Error("Unexpected local response.");
      }
      const json = await readJson(response);
      return response.statusCode === 200
        ? { json }
        : Schema.decodeUnknownSync(Schema.Struct({ error: failure }))(json);
    },
    catch: () =>
      unavailable ??
      `Cannot reach Friction. Check the port and private data directory. To start the server, run\n  ${serverCommand(settings)}`,
  });
  if ("error" in result) return yield* Effect.fail(result.error);
  return result.json;
});
