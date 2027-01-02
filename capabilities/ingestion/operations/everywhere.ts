import { createHash } from "node:crypto";
import type { Developer } from "@friction/access";
import { moments, titleFrom } from "@friction/sources";
import { importedSessions } from "@friction/sources/changes";
import type { WorkspaceSelection } from "@friction/workspaces";
import { Effect } from "effect";
import { SessionUnlisted } from "../core/errors.ts";
import { importerForSelection } from "./authorization.ts";
import type { PrepareImport } from "./prepare.ts";
import type { CredentialScanner } from "./redaction/index.ts";
import { sessionsEverywhere, type AgentHomes } from "./session/everywhere.ts";
import { formats } from "./session/formats.ts";

/** Imports for someone who isn't in the directory where the agent ran, such as in a browser. */
export function importsFromEverywhere(scanner: CredentialScanner, prepare: PrepareImport) {
  const everywhere = sessionsEverywhere(formats, scanner);

  /** The latest sessions of every agent, and which of them the Workspace has already. */
  const list = Effect.fn(function* (
    developer: Developer,
    selection: WorkspaceSelection,
    homes: AgentHomes,
    search: string,
  ) {
    const { importer } = yield* importerForSelection(developer, selection);
    const { sessions, unfinished, older } = yield* Effect.promise(() =>
      everywhere.list(homes, search),
    ).pipe(Effect.flatMap(Effect.fromResult));
    const saved = yield* importedSessions(
      importer,
      sessions.map(({ session }) => session),
    );
    return {
      sessions: sessions.map(({ id, type, session, title, directory, changedAt, recordCount }) => {
        const source = saved.find((each) => each.type === type && each.externalId === session);
        // A session only grows, so counting tells whether there's more without comparing Records.
        const imported = source
          ? { source: source.id, hasNew: recordCount > source.recordCount }
          : null;
        return { id, agent: type, title, directory, changedAt, imported };
      }),
      unfinished,
      older,
    };
  });

  /** Previews a listed session, and tells what happened in all of it. */
  const review = Effect.fn(function* (
    developer: Developer,
    selection: WorkspaceSelection,
    id: string,
  ) {
    const { importer } = yield* importerForSelection(developer, selection);
    const session = yield* Effect.promise(() => everywhere.find(id));
    if (!session) return yield* Effect.fail(new SessionUnlisted());
    const { type, path } = session;
    const prepared = yield* prepare(importer, selection, type, { type: "file", path });
    const { records } = prepared.projected.source;
    const request = records.find((record) => record.kind === "request");
    const title = request ? titleFrom(request.text) : null;
    // The whole session can give away a credential that its first request alone didn't.
    if (title !== null) everywhere.keepTitle(session, title);
    return {
      ...prepared.review,
      agent: type,
      title,
      digest: createHash("sha256").update(JSON.stringify(records)).digest("hex"),
      from: records.length - prepared.review.added + 1,
      moments: moments(records),
    };
  });

  return { list, review };
}
