import { mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { developer } from "@friction/access/testing";
import { openSessionImports } from "@friction/ingestion";
import { readSources } from "@friction/sources";
import { Effect, Schema } from "effect";
import { openDatabase } from "./sources.ts";

const Transcripts = Schema.NonEmptyArray(Schema.String);

// Imports Codex transcripts as the application would, and sends their masked Records to the parent.
async function serve() {
  const received = new Promise<unknown>((resolve) => process.once("message", resolve));
  const transcripts = Schema.decodeUnknownSync(Transcripts)(await received);

  await using database = await openDatabase();
  using directory = mkdtempDisposableSync(join(tmpdir(), "friction-sessions-"));
  const workspace = await database.createWorkspace();
  const selection = { type: "name", name: workspace.name } as const;
  const path = join(directory.path, "session.jsonl");

  const importing = Effect.gen(function* () {
    const imports = yield* openSessionImports();
    const sessions = [];
    for (const transcript of transcripts) {
      writeFileSync(path, transcript);
      const preview = yield* imports.preview(developer, selection, "codex", { type: "file", path });
      if (preview.previewId === null) return yield* Effect.die("Nothing to import.");
      const { sourceId } = yield* imports.reviews.confirm(developer, preview.previewId);
      sessions.push(
        ...(yield* readSources(developer.in(workspace.id), [sourceId], {
          maxCharacters: 1_000_000,
        })),
      );
    }
    return sessions;
  }).pipe(Effect.scoped);

  const sessions = await database.run(importing);
  // A long message is sent in parts, and disconnecting before the last one loses it all.
  await new Promise<void>((resolve, reject) =>
    process.send?.(sessions, undefined, undefined, (error) => (error ? reject(error) : resolve())),
  );
}

if (import.meta.main) {
  try {
    await serve();
  } catch {
    console.error("Could not import the sessions.");
    process.exitCode = 1;
  } finally {
    if (process.connected) process.disconnect?.();
  }
}
