import { fork } from "node:child_process";
import { once } from "node:events";
import { Schema } from "effect";

const Workspace = Schema.Struct({
  records: Schema.NonEmptyArray(
    Schema.StructWithRest(
      Schema.Struct({
        sourceId: Schema.String,
        ref: Schema.String,
        position: Schema.Int,
        kind: Schema.String,
        content: Schema.String,
        nextContentOffset: Schema.optionalKey(Schema.Json),
      }),
      [Schema.Record(Schema.String, Schema.Json)],
    ),
  ),
  sourceIds: Schema.NonEmptyArray(Schema.String),
  skill: Schema.String,
  url: Schema.String,
  token: Schema.String,
  // Where the analyze command sends an Analysis, with the developer credential it sends.
  analyses: Schema.Struct({
    url: Schema.String,
    authorization: Schema.String,
    workspace: Schema.String,
  }),
});

export type Workspace = typeof Workspace.Type;

function requireCompleteEvidence(records: Workspace["records"], sessionCount: number) {
  const sources = new Set(records.map((record) => record.sourceId));
  const isShortened = records.some((record) => record.nextContentOffset !== undefined);
  if (sources.size !== sessionCount || isShortened) {
    throw new Error("Expected distinct Sources with complete Record content.");
  }
}

export async function openWorkspace(transcripts: readonly string[]) {
  const server = fork(new URL("../../app/testing/investigation.ts", import.meta.url), {
    execArgv: [],
  });
  const exited = once(server, "exit");
  const close = async () => {
    if (server.connected) server.disconnect();
    await exited;
  };

  try {
    const ready = once(server, "message");
    server.send(transcripts);
    const message: unknown = (await Promise.race([ready, exited]))[0];
    if (!Schema.is(Workspace)(message)) throw new Error("Workspace startup failed.");
    requireCompleteEvidence(message.records, transcripts.length);
    return { ...message, [Symbol.asyncDispose]: close };
  } catch (error) {
    await close();
    throw error;
  }
}
