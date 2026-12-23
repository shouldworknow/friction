import { Effect } from "effect";
import { SqlClient } from "effect/sql";
import {
  DummyDriver,
  Kysely,
  PostgresAdapter,
  PostgresIntrospector,
  PostgresQueryCompiler,
  type Compilable,
} from "kysely";

// Kysely compiles statements. Effect supplies the connection and current transaction.
export function createDatabase<Tables>() {
  return new Kysely<Tables>({
    dialect: {
      createAdapter: () => new PostgresAdapter(),
      createDriver: () => new DummyDriver(),
      createIntrospector: (database) => new PostgresIntrospector(database),
      createQueryCompiler: () => new PostgresQueryCompiler(),
    },
  });
}

export const query = Effect.fn(function* <Row extends object>(builder: Compilable<Row>) {
  const client = yield* SqlClient.SqlClient;
  const { sql, parameters } = builder.compile();
  return yield* client.unsafe<Row>(sql, parameters);
});
