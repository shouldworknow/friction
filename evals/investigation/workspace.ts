import { fork } from "node:child_process";
import { once } from "node:events";
import { Schema } from "effect";

const workspace = Schema.Struct({
  records: Schema.NonEmptyArray(
    Schema.StructWithRest(
      Schema.Struct({
        sourceId: Schema.String,
        ref: Schema.String,
        position: Schema.Int,
        kind: Schema.String,
        content: Schema.String,
      }),
      [Schema.Record(Schema.String, Schema.Json)],
    ),
  ),
  sourceIds: Schema.NonEmptyArray(Schema.String),
  skill: Schema.String,
  url: Schema.String,
  authorization: Schema.String,
});

export type Workspace = typeof workspace.Type;

export async function openWorkspace(transcripts: readonly string[]) {
  const server = fork(new URL("../../app/testing/investigation.ts", import.meta.url), {
    execArgv: [],
  });
  const closed = once(server, "exit");
  const close = async () => {
    if (server.connected) server.disconnect();
    await closed;
  };
  try {
    const ready = once(server, "message");
    server.send(transcripts);
    const message: unknown = (await Promise.race([ready, closed]))[0];
    if (!Schema.is(workspace)(message)) throw new Error("Workspace startup failed.");
    const sources = new Set(message.records.map((record) => record.sourceId));
    if (
      sources.size !== transcripts.length ||
      message.records.some((record) => "nextContentOffset" in record)
    ) {
      throw new Error("Expected distinct Sources with complete Record content.");
    }
    return { ...message, [Symbol.asyncDispose]: close };
  } catch (error) {
    await close();
    throw error;
  }
}
