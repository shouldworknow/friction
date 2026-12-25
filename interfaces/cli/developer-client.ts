import { request, type IncomingMessage } from "node:http";
import { Effect, Schema } from "effect";
import { serverCommand, type CliSettings } from "./commands.ts";
import { lines, text } from "./output.ts";

// Never send the developer bearer or Workspace data through an environment proxy.
// node:http also leaves redirects to the caller. Only accept the local API response.
function send(settings: CliSettings, path: string, body: object, timeoutMs: number) {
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

async function post(settings: CliSettings, path: string, body: object, timeoutMs: number) {
  const response = await send(settings, path, body, timeoutMs);
  const { statusCode: status } = response;
  if (status === 200 || status === 400 || status === 500)
    return { status, json: await readJson(response) };

  response.destroy();
  if (status === 401) return { status };
  throw new Error("Unexpected local response.");
}

function unreachable(settings: CliSettings) {
  return lines([
    text`Cannot reach Friction. Check the port and private data directory. To start the server, run`,
    text`  ${serverCommand(settings)}`,
  ]);
}

export const developerRequest = Effect.fn(function* <E>(
  settings: CliSettings,
  path: `/api/${string}`,
  body: object,
  failure: Schema.Decoder<E>,
  {
    timeoutMs = 10_000,
    unavailable = unreachable(settings),
  }: { timeoutMs?: number; unavailable?: string | undefined } = {},
) {
  const reply = yield* Effect.tryPromise({
    try: () => post(settings, path, body, timeoutMs),
    catch: () => unavailable,
  });
  if (reply.status === 200) return reply.json;
  if (reply.status === 401)
    return yield* Effect.fail(
      "Friction rejected the developer credential. Check the port and data directory.",
    );
  const { error } = yield* Schema.decodeUnknownEffect(Schema.Struct({ error: failure }))(
    reply.json,
  ).pipe(Effect.mapError(() => unavailable));
  return yield* Effect.fail(error);
});

export function readResponse<A>(schema: Schema.Decoder<A>, response: unknown) {
  return Schema.decodeUnknownEffect(schema)(response).pipe(
    Effect.mapError(
      () =>
        "Could not read the response from Friction. The server and this CLI may be different versions. Restart the server and retry.",
    ),
  );
}
