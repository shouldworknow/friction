import { existsSync, mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PgClient } from "@effect/sql-pg";
import { Effect } from "effect";
import { expect, test } from "vite-plus/test";
import { postgres } from "../runtime/local/postgres.ts";

type Config = Effect.Success<ReturnType<typeof postgres>>;

function whileRunning<A, E>(directory: string, use: (config: Config) => Effect.Effect<A, E>) {
  return Effect.runPromise(Effect.scoped(Effect.flatMap(postgres(directory), use)));
}

function listenAddresses(config: Config) {
  return Effect.provide(
    Effect.flatMap(PgClient.PgClient, (sql) => sql`show listen_addresses`),
    PgClient.layer(config),
  );
}

test("PostgreSQL listens only on its private socket", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-test-"));

  const addresses = await whileRunning(data.path, listenAddresses);

  expect(addresses).toEqual([{ listen_addresses: "" }]);
}, 20_000);

test("a second start fails and leaves the running cluster alone", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-test-"));

  const { error, addresses } = await whileRunning(data.path, (config) =>
    Effect.all({
      error: Effect.flip(Effect.scoped(postgres(data.path))),
      addresses: listenAddresses(config),
    }),
  );

  expect(error.message).toMatch(/lock file .* already exists/);
  expect(addresses).toHaveLength(1);
}, 20_000);

test("closing a cluster stops PostgreSQL and removes its socket directory", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-test-"));

  const { host } = await whileRunning(data.path, (config) => Effect.succeed(config));

  expect(existsSync(host)).toBe(false);
  expect(existsSync(join(data.path, "postmaster.pid"))).toBe(false);
}, 20_000);
