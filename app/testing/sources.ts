import { randomUUID } from "node:crypto";
import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  developer,
  grantAccess,
  inWorkspace,
  recordAccess,
  revokeAccess,
  withoutPermission,
  withTestPermissions,
} from "@friction/access/testing";
import { removeSource } from "@friction/sources";
import type { RedactedRecord, SourceId, SourceImport } from "@friction/sources/core";
import {
  confirmSource,
  listSources,
  previewSource,
  readRecord,
  readSource,
} from "@friction/sources/testing";
import type { WorkspaceSelection } from "@friction/workspaces";
import { Effect, Layer, ManagedRuntime } from "effect";
import type { SqlClient } from "effect/sql";
import { migratedDatabase } from "./database.ts";
import { sessionId } from "./imports.ts";
import * as workspaces from "./workspaces.ts";

export const request = { kind: "request", turn: 1, line: 3, text: "Plan the cycle" } as const;
export const answer = {
  kind: "agent",
  turn: 1,
  line: 6,
  text: "Here's the plan.",
  phase: "final",
} as const;
export const followUp = { ...request, turn: 2, line: 9, text: "Adjust capacity" } as const;

export const lookup = {
  kind: "action",
  turn: 1,
  line: 4,
  server: "harbor",
  tool: "find",
  payloadJson: '{"id":9007199254740993}',
} as const;
export const lookupResult = {
  kind: "feedback",
  turn: 1,
  line: 4,
  actionPosition: 2,
  status: "completed",
  payloadJson: '{"structuredContent":{"id":9007199254740993}}',
} as const;

export const versions = { importerVersion: "1", redactionVersion: "2" };

export function session(...records: [RedactedRecord, ...RedactedRecord[]]): SourceImport {
  return { type: "codex", externalId: sessionId, ...versions, records };
}

const nothingExposed = async () => false;

// Previews and confirms a session, as a developer's import does.
export const importSession = Effect.fn(function* (
  workspace: { id: string; name: string },
  input: SourceImport,
) {
  const permission = developer.authorize("ingestion.importSession", workspace.id);
  const selection = { type: "name", name: workspace.name } as const;
  const preview = yield* previewSource(permission, selection, input, nothingExposed);
  return yield* confirmSource(permission, preview);
});

export async function openDatabase() {
  await using setup = new AsyncDisposableStack();
  const data = setup.use(mkdtempDisposableSync(join(tmpdir(), "friction-sources-")));
  const database = Layer.unwrap(migratedDatabase(data.path));
  const runtime = setup.use(ManagedRuntime.make(database));
  const opened = setup.move();

  const run = <A, E>(operation: Effect.Effect<A, E, SqlClient.SqlClient>) =>
    runtime.runPromise(withTestPermissions(operation));

  async function createWorkspace() {
    const { id, name } = await run(workspaces.createWorkspace(randomUUID()));
    const workspaceId = withoutPermission(id);
    const authorizeImport = () => developer.authorize("ingestion.importSession", id);

    return {
      id,
      name,
      importSession: (input: SourceImport) => run(importSession({ id, name }, input)),
      preview: (
        input: SourceImport,
        {
          selection = { type: "name", name },
          matches = nothingExposed,
        }: { selection?: WorkspaceSelection; matches?: Parameters<typeof previewSource>[3] } = {},
      ) => run(previewSource(authorizeImport(), selection, input, matches)),
      confirm: (preview: Parameters<typeof confirmSource>[1]) =>
        run(confirmSource(authorizeImport(), preview)),
      remove: (
        source: { id: SourceId; recordCount: number },
        selection: WorkspaceSelection = { type: "name", name },
      ) =>
        run(
          removeSource(developer.authorize("sources.remove", id), source.id, {
            selection,
            recordCount: source.recordCount,
          }),
        ),
      listSources: () => run(listSources(id)),
      readSource: (sourceId: SourceId) => run(readSource(id, sourceId)),
      readRecord: (ref: string) => run(readRecord(id, ref)),
      grantAccess: (client: string) =>
        run(inWorkspace(workspaceId, grantAccess(workspaceId, client, randomUUID()))),
      revokeAccess: (client: string) =>
        run(inWorkspace(workspaceId, revokeAccess(workspaceId, client))),
      recordAccess: (grantId: string) => run(inWorkspace(workspaceId, recordAccess(grantId))),
      linkProject: (projectKey: string) => run(workspaces.linkWorkspace(projectKey, name)),
    };
  }

  return { run, createWorkspace, [Symbol.asyncDispose]: () => opened.disposeAsync() };
}
