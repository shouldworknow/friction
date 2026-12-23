import { existsSync, mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PgClient } from "@effect/sql-pg";
import { Effect } from "effect";
import { expect, test } from "vite-plus/test";
import { postgres } from "../runtime/local/postgres.ts";

test("a second start leaves the running socket-only cluster alone", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-test-"));
  const run = Effect.gen(function* () {
    const config = yield* postgres(data.path);
    const error = yield* Effect.flip(Effect.scoped(postgres(data.path)));
    expect(error.message).toMatch(/lock file .* already exists/);

    const listAddresses = Effect.gen(function* () {
      const sql = yield* PgClient.PgClient;
      return yield* sql`show listen_addresses`;
    });
    const addresses = yield* Effect.provide(listAddresses, PgClient.layer(config));
    expect(addresses).toEqual([{ listen_addresses: "" }]);
    return config.host;
  });
  const host = await Effect.runPromise(Effect.scoped(run));
  expect(existsSync(host)).toBe(false);
  expect(existsSync(join(data.path, "postmaster.pid"))).toBe(false);
}, 20_000);
