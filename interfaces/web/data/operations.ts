import type { AsDeveloper, DeveloperPermissions } from "@friction/access";
import type { PermissionRefused } from "@friction/access/core";
import { logUnexpected } from "@friction/diagnostics";
import { resolveWorkspace } from "@friction/workspaces";
import { Effect, type Schema } from "effect";
import type { SqlClient, SqlError } from "effect/sql";
import type { Problem } from "../contract.ts";
import { explain, type Explained, isExplained, unexpected } from "./problems.ts";

type Unexpected = PermissionRefused | SqlError.SqlError | Schema.SchemaError;
type Operation<A> = (
  developer: DeveloperPermissions,
) => Effect.Effect<A, Explained | Unexpected, SqlClient.SqlClient>;

/** Run operations as the developer. The log tells by its name which one failed. */
export interface Runners {
  /** Rejects with a message that's safe to show. */
  read: <A>(name: string, operation: Operation<A>) => Promise<A>;
  /** Like `read`, but answers with what the person can be told about a failure, if anything. */
  readOrExplain: <A>(name: string, operation: Operation<A>) => Promise<A | Problem>;
  /** Answers with what the person can do about a failure. */
  answer: <A>(name: string, operation: Operation<A>) => Promise<A | Problem>;
}

export const openRunners = Effect.fn(function* (asDeveloper: AsDeveloper) {
  const services = yield* Effect.context<SqlClient.SqlClient>();
  const runners: Runners = {
    read: (name, operation) =>
      worded(name, asDeveloper(operation)).pipe(
        Effect.mapError((problem) => new Error(problem)),
        Effect.runPromiseWith(services),
      ),
    readOrExplain: (name, operation) =>
      runners.read(name, (developer) =>
        operation(developer).pipe(
          Effect.catchIf(isExplained, (error) => Effect.succeed({ problem: explain(error) })),
        ),
      ),
    answer: (name, operation) =>
      worded(name, asDeveloper(operation)).pipe(
        Effect.catch((problem) => Effect.succeed({ problem })),
        Effect.runPromiseWith(services),
      ),
  };
  return runners;
});

/** Logs a failure that nobody can act on, and puts every failure into words. */
function worded<A, R>(name: string, effect: Effect.Effect<A, Explained | Unexpected, R>) {
  return effect.pipe(
    logUnexpected(`web.${name}`, isExplained),
    Effect.mapError((error) => (isExplained(error) ? explain(error) : unexpected)),
    Effect.catchDefect(() => Effect.fail(unexpected)),
  );
}

/** Selects a Workspace by the name in a page's address. */
export const named = (name: string) => ({ type: "name", name }) as const;

/** A Workspace that a page's address names, or nothing when there's none. */
export const findWorkspace = (developer: DeveloperPermissions, name: string) =>
  resolveWorkspace(developer.installation("workspaces.resolve"), named(name)).pipe(
    Effect.catchTag(["WorkspaceUnknown", "InvalidWorkspaceName"], () => Effect.succeed(undefined)),
  );
