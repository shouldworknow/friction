import { mkdtempDisposableSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect, Schema } from "effect";
import { runtime, connect } from "./mcp.ts";
import { grant, save } from "./sessions.ts";

type Server = Awaited<ReturnType<typeof runtime>>;
type Client = Awaited<ReturnType<typeof connect>>["client"];

const Transcripts = Schema.NonEmptyArray(Schema.String);
const RecordPage = Schema.Struct({
  records: Schema.NonEmptyArray(Schema.JsonObject),
  nextOffset: Schema.NullOr(Schema.Int),
});

// Keep the grant on the private IPC channel. The parent owns the lifetime of the Workspace.
async function serve() {
  const disconnected = new Promise<void>((resolve) => process.once("disconnect", resolve));
  const received = new Promise<unknown>((resolve) => process.once("message", resolve));
  const message = await Promise.race([received, disconnected]);
  const transcripts = Schema.decodeUnknownSync(Transcripts)(message);

  using root = mkdtempDisposableSync(join(tmpdir(), "friction-investigation-"));
  await using server = await runtime(root.path);
  const workspace = await prepareWorkspace(server, join(root.path, "session.jsonl"), transcripts);
  if (process.connected) process.send?.(workspace);
  await disconnected;
}

async function prepareWorkspace(server: Server, path: string, transcripts: readonly string[]) {
  const name = "Harbor";
  const headers = await grant(server, name);
  const sourceIds = [];
  for (const transcript of transcripts) sourceIds.push(await save(server, path, transcript, name));

  await using session = await connect(server.url, headers);
  return {
    records: await readAllRecords(session.client, sourceIds),
    sourceIds,
    skill: readFileSync(join(server.settings.skillBundle, "SKILL.md"), "utf8"),
    url: server.url.href,
    token: headers["Authorization"]?.replace(/^Bearer /, ""),
    analyses: {
      url: new URL("/api/analyses", server.url).href,
      authorization: await Effect.runPromise(server.settings.authorization),
      workspace: name,
    },
  };
}

async function readAllRecords(client: Client, sourceIds: string[]) {
  const records = [];
  let offset: number | null = 0;
  while (offset !== null) {
    const response = await client.callTool({
      name: "read_records",
      arguments: { view: "full", sourceIds, offset },
    });
    const page: typeof RecordPage.Type = Schema.decodeUnknownSync(RecordPage)(
      response.structuredContent,
    );
    records.push(...page.records);
    offset = page.nextOffset;
  }
  return records;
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
