import { mkdtempDisposableSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Schema } from "effect";
import { runtime, connect } from "./mcp.ts";
import { grant, save } from "./sessions.ts";

async function snapshot(session: Awaited<ReturnType<typeof connect>>, sourceIds: string[]) {
  const records = [];
  let offset: number | null = 0;
  do {
    const response = await session.client.callTool({
      name: "read_records",
      arguments: { view: "full", sourceIds, offset },
    });
    const page = Schema.decodeUnknownSync(
      Schema.Struct({
        records: Schema.NonEmptyArray(Schema.JsonObject),
        nextOffset: Schema.NullOr(Schema.Int),
      }),
    )(response.structuredContent);
    records.push(...page.records);
    offset = page.nextOffset;
  } while (offset !== null);

  return records;
}

// Keep the grant on the private IPC channel. The parent owns the lifetime of the Workspace.
async function serve() {
  const closed = new Promise<void>((resolve) => process.once("disconnect", resolve));
  const message = await Promise.race([
    new Promise<unknown>((resolve) => process.once("message", resolve)),
    closed,
  ]);
  const transcripts = Schema.decodeUnknownSync(Schema.NonEmptyArray(Schema.String))(message);
  using root = mkdtempDisposableSync(join(tmpdir(), "friction-investigation-"));
  await using server = await runtime(root.path);
  const headers = await grant(server);
  const sourceIds = [];
  for (const transcript of transcripts) {
    sourceIds.push(await save(server, join(root.path, "session.jsonl"), transcript));
  }
  await using session = await connect(server.url, headers);
  const records = await snapshot(session, sourceIds);
  const skill = readFileSync(join(server.settings.skillBundle, "SKILL.md"), "utf8");
  if (process.connected)
    process.send?.({
      records,
      sourceIds,
      skill,
      url: server.url.href,
      authorization: headers["Authorization"],
    });
  await closed;
}

if (import.meta.main) {
  try {
    await serve();
  } catch {
    console.error("Could not prepare the disposable Investigation Workspace.");
    process.exitCode = 1;
    if (process.connected) process.disconnect?.();
  }
}
