import { Effect, Logger, References, Result, Schema } from "effect";
import { SqlError } from "effect/sql";
import { expect, test } from "vite-plus/test";
import { logUnexpected } from "./index.ts";

const secret = "private Record";

class Refused extends Schema.TaggedError<Refused>()("Refused", {}) {}
class Unreadable extends Schema.TaggedError<Unreadable>()("Unreadable", {
  quoted: Schema.String,
}) {}

function loggedBy<E>(effect: Effect.Effect<unknown, E>) {
  const entries: object[] = [];
  const logger = Logger.make(({ message, fiber }) => {
    entries.push({ message, ...fiber.getRef(References.CurrentLogAnnotations) });
  });
  const isExpected = (error: E) => error instanceof Refused;
  Effect.runSyncExit(
    effect.pipe(logUnexpected("sources.show", isExpected), Effect.provide(Logger.layer([logger]))),
  );
  expect(JSON.stringify(entries)).not.toContain(secret);
  return entries;
}

const durationMs: unknown = expect.any(Number);
const entry = { message: ["sources.show failed unexpectedly"], durationMs };

test("an unexpected failure is logged by its tag, without what it quotes", () => {
  expect(loggedBy(Effect.fail(new Unreadable({ quoted: secret })))).toEqual([
    { ...entry, error: "Unreadable" },
  ]);
});

test("a database failure is logged with its SQL state", () => {
  const cause = Object.assign(new Error(secret), { code: "42P01" });
  const reason = new SqlError.SqlSyntaxError({ cause, message: secret });

  expect(loggedBy(Effect.fail(new SqlError.SqlError({ reason })))).toEqual([
    { ...entry, error: "SqlSyntaxError", sqlState: "42P01" },
  ]);
});

test("a bug is logged with where it was thrown", () => {
  const broken = Effect.sync(() => {
    throw new TypeError(`${secret}\n    at ${secret}:1:1`);
  });

  const thrownAt: unknown = expect.stringContaining("index.test.ts");
  expect(loggedBy(broken)).toEqual([{ ...entry, error: "TypeError", thrownAt }]);
});

test.for([
  ["something other than an error", secret, "string"],
  [
    "an error without a stack",
    Object.assign(new RangeError(secret), { stack: undefined }),
    "RangeError",
  ],
] as const)("a bug that throws %s is logged by its kind alone", ([, thrown, error]) => {
  expect(loggedBy(Effect.die(thrown))).toEqual([{ ...entry, error }]);
});

test.for([
  ["success", Effect.void],
  ["an expected failure", Effect.fail(new Refused())],
  ["an interruption", Effect.interrupt],
] as const)("%s isn't logged", ([, effect]) => {
  expect(loggedBy<unknown>(effect)).toEqual([]);
});

test("the failure still reaches the caller", () => {
  const failing = Effect.fail(new Refused()).pipe(logUnexpected("sources.show", () => false));

  expect(Effect.runSync(Effect.result(failing))).toEqual(Result.fail(new Refused()));
});
