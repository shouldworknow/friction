import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect } from "effect";
import { requestSources } from "@friction/cli/testing";
import { connect, refusalText, runtime } from "./mcp.ts";
import { grant, preview, save } from "./sessions.ts";

export async function openWorkspace() {
  await using setup = new AsyncDisposableStack();
  const data = setup.use(mkdtempDisposableSync(join(tmpdir(), "friction-reader-")));
  const server = setup.use(await runtime(data.path));
  const { client } = setup.use(await connect(server.url, await grant(server)));
  // Once it has listed the tools, the client checks every result against the tool's output schema.
  await client.listTools();
  const opened = setup.move();

  const callTool = (name: string, args: Record<string, unknown> = {}) =>
    client.callTool({ name, arguments: args });

  async function refusalFrom(name: string, args: Record<string, unknown>) {
    const { isError, content } = await callTool(name, args);
    if (isError !== true) throw new Error(`Expected ${name} to be refused.`);
    return refusalText(content);
  }

  const path = join(data.path, "session.jsonl");

  return {
    importSession: (transcript: string, workspace = "Harbor") =>
      save(server, path, transcript, workspace),
    previewImport: async (transcript: string) => {
      const { summary, inspect } = await preview(server, path, transcript);
      return { summary, records: await inspect() };
    },
    removeSource: (id: string, recordCount: number) =>
      Effect.runPromise(
        requestSources(server.settings, {
          action: "remove",
          investigations: [],
          selection: { name: "Harbor" },
          id,
          recordCount,
        }),
      ),
    cli: server.run,
    callTool,
    listSources: async (filter?: Record<string, unknown>) =>
      (await callTool("list_sources", filter)).structuredContent,
    listRefusal: (filter: Record<string, unknown>) => refusalFrom("list_sources", filter),
    readRecords: async (filter: Record<string, unknown>) =>
      (await callTool("read_records", filter)).structuredContent,
    refusal: (filter: Record<string, unknown>) => refusalFrom("read_records", filter),
    accessStatus: () => server.run("access", "status", "codex", "--workspace", "Harbor"),
    [Symbol.asyncDispose]: () => opened.disposeAsync(),
  };
}
