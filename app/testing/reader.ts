import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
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

  const call = async (name: string, args: Record<string, unknown> = {}) =>
    (await client.callTool({ name, arguments: args })).structuredContent;

  return {
    importSession: (transcript: string) =>
      save(server, join(data.path, "session.jsonl"), transcript),
    listSources: () => call("list_sources"),
    readRecords: (filter: Record<string, unknown>) => call("read_records", filter),
    [Symbol.asyncDispose]: () => opened.disposeAsync(),
  };
}
