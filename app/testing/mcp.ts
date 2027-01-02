import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { Effect, Exit, Layer, Scope, Schema } from "effect";
import { assembleCli } from "../assembly/cli.ts";
import { start } from "../assembly/server.ts";
import { requireReader } from "@friction/access";
import { Advice, WorkspaceRead } from "@friction/sources/testing";
import { McpServer, Tool, Toolkit } from "effect/ai";

// Exercise the complete grant check without exposing a diagnostic tool in production.
const probe = Toolkit.make(
  Tool.make("probe", {
    description: "Return the authorized Workspace ID for this test.",
    parameters: Schema.Struct({ fail: Schema.optionalKey(Schema.Boolean) }),
    success: Schema.Struct({ id: Schema.String }),
    failure: Advice,
    dependencies: [WorkspaceRead],
  })
    .annotate(Tool.Readonly, true)
    .annotate(Tool.OpenWorld, false),
);

const registrations = McpServer.toolkit(probe).pipe(
  Layer.provide(
    probe.toLayer({
      probe: ({ fail }) =>
        Effect.flatMap(WorkspaceRead, (read) =>
          read((reader) =>
            Effect.gen(function* () {
              const id = yield* Effect.orDie(requireReader(reader, "sources.read"));
              if (fail) return yield* new Advice({ message: "Read failed" });
              return { id };
            }),
          ),
        ),
    }),
  ),
);

export function probeRuntime(root: string, dev = false) {
  return runtime(root, dev, registrations);
}

const { cliSettings, executeCli } = assembleCli(
  join(import.meta.dirname, "../entrypoints"),
  () => () => Effect.void,
);
export async function runtime(root: string, dev = false, tools?: typeof registrations) {
  const scope = await Effect.runPromise(Scope.make());
  const close = () => Effect.runPromise(Scope.close(scope, Exit.void));
  try {
    const { url } = await Effect.runPromise(Scope.provide(start(root, 0, dev, tools), scope));
    const port = Number(url.port);
    const run = (...args: string[]) => Effect.runPromise(executeCli(root, args, root, port, dev));
    const headers = async (...args: string[]) =>
      Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Record(Schema.String, Schema.String)))(
        await run("mcp", "headers", ...args),
      );
    return {
      settings: cliSettings(root, port, dev),
      url: new URL("/mcp", url),
      run,
      headers,
      [Symbol.asyncDispose]: close,
    };
  } catch (error) {
    await close();
    throw error;
  }
}

const textAlone = Schema.decodeUnknownSync(
  Schema.Tuple([Schema.Struct({ type: Schema.Literal("text"), text: Schema.String })]),
);

/** The words an agent reads when a tool refuses a call. */
export function refusalText(content: unknown) {
  return textAlone(content)[0].text;
}

export async function connect(url: URL, headers: Record<string, string> = {}) {
  const client = new Client({ name: "investigator", version: "1" });
  const transport = new StreamableHTTPClientTransport(url, { requestInit: { headers } });
  await client.connect(transport);
  return { client, transport, [Symbol.asyncDispose]: () => client.close() };
}
