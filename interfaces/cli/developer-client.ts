import { request, type IncomingMessage } from "node:http";
import { Effect, Schema } from "effect";
import { serverCommand, type CliSettings } from "./commands.ts";
import { lines, text } from "./output.ts";

type Message = {
  port: number;
  path: string;
  authorization: string;
  body: object;
  deadline: AbortSignal;
};

// Never send the developer bearer or Workspace data through an environment proxy.
// node:http also leaves redirects to the caller. Only accept the local API response.
function send({ port, path, authorization, body, deadline }: Message) {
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
          authorization,
          "content-type": "application/json",
        },
        signal: deadline,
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

async function post(message: Message) {
  const response = await send(message);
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
  {
    failure,
    explain,
    timeoutMs = 10_000,
    unavailable = unreachable(settings),
    overdue = unavailable,
  }: {
    failure: Schema.Decoder<E>;
    explain: (error: E) => string;
    timeoutMs?: number;
    unavailable?: string | undefined;
    /** What to say when no answer came in time, if that doesn't mean the server is out of reach. */
    overdue?: string;
  },
) {
  // Nothing was sent yet, so a problem here can't have changed anything.
  const authorization = yield* settings.authorization;
  if (authorization === undefined) return yield* Effect.fail(unreachable(settings));

  const { port } = settings;
  const deadline = AbortSignal.timeout(timeoutMs);
  const reply = yield* Effect.tryPromise({
    try: () => post({ port, path, authorization, body, deadline }),
    catch: () => (deadline.aborted ? overdue : unavailable),
  });
  if (reply.status === 200) return reply.json;
  if (reply.status === 401)
    return yield* Effect.fail(
      "Friction rejected the developer credential. Check the port and data directory.",
    );
  const refusal = Schema.Union([
    Schema.Struct({ failure }),
    Schema.Struct({ error: Schema.String }),
  ]);
  const refused = yield* Schema.decodeUnknownEffect(refusal)(reply.json).pipe(
    Effect.mapError(() => unavailable),
  );
  return yield* Effect.fail("failure" in refused ? explain(refused.failure) : refused.error);
});

export function readResponse<A>(schema: Schema.Decoder<A>, response: unknown) {
  return Schema.decodeUnknownEffect(schema)(response).pipe(
    Effect.mapError(
      () =>
        "Could not read the response from Friction. The server and this CLI may be different versions. Restart the server and retry.",
    ),
  );
}
