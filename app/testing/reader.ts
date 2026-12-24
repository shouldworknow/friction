import { mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect, Schema } from "effect";
import { requestImport, requestSources, Summary } from "@friction/cli/testing";
import { connect, runtime } from "./mcp.ts";
import { grant, save } from "./sessions.ts";

/** An empty Workspace and an agent connected to it over MCP, with access to read it. */
export async function openWorkspace() {
  await using setup = new AsyncDisposableStack();
  const data = setup.use(mkdtempDisposableSync(join(tmpdir(), "friction-reader-")));
  const server = setup.use(await runtime(data.path));
  const { client } = setup.use(await connect(server.url, await grant(server)));
  // Once it has listed the tools, the client checks every result against the tool's output schema.
  await client.listTools();
  const opened = setup.move();

  const call = (name: string, args: Record<string, unknown> = {}) =>
    client.callTool({ name, arguments: args });

  const path = join(data.path, "session.jsonl");
  const request = (body: object) => Effect.runPromise(requestImport(server.settings, body));

  return {
    importSession: (transcript: string, workspace = "Harbor") =>
      save(server, path, transcript, workspace),
    /** What a developer sees before saving: the summary and the first page of Records. */
    previewImport: async (transcript: string) => {
      writeFileSync(path, transcript);
      const selection = { name: "Harbor" };
      const summary = await request({ action: "preview", selection, transcript: { path } });
      const { previewId } = Schema.decodeUnknownSync(Summary)(summary);
      return { summary, records: await request({ action: "inspect", previewId, offset: 0 }) };
    },
    removeSource: (id: string, recordCount: number) =>
      Effect.runPromise(
        requestSources(server.settings, {
          action: "remove",
          selection: { name: "Harbor" },
          id,
          recordCount,
        }),
      ),
    cli: server.run,
    listSources: async () => (await call("list_sources")).structuredContent,
    readRecords: async (filter: Record<string, unknown>) =>
      (await call("read_records", filter)).structuredContent,
    /** What the agent is told when a read is refused. */
    refusal: async (filter: Record<string, unknown>) => {
      const { isError, content } = await call("read_records", filter);
      if (isError !== true) throw new Error("Expected the read to be refused.");
      return JSON.stringify(content);
    },
    accessStatus: () => server.run("access", "status", "codex", "--workspace", "Harbor"),
    [Symbol.asyncDispose]: () => opened.disposeAsync(),
  };
}
