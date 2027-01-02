import type { Reader } from "@friction/access";
import { Context, type Effect, Schema } from "effect";
import type { SqlClient } from "effect/sql";

/**
 * What a read tool tells the agent when it can't answer. MCP sends an Error's message
 * as written, where a plain string would arrive quoted and escaped.
 */
export class Advice extends Schema.Error<Advice>("Advice")({ message: Schema.String }) {}

// Read tools supply their query. Whoever serves them has Access find out from the grant who is
// reading, and where. Both fail with advice for the agent, which is all that a tool can return.
export class WorkspaceRead extends Context.Service<
  WorkspaceRead,
  <A>(
    query: (reader: Reader) => Effect.Effect<A, Advice, SqlClient.SqlClient>,
  ) => Effect.Effect<A, Advice>
>()("@friction/sources/WorkspaceRead") {}
