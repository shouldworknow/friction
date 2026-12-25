import { Cause, Effect, Predicate, Result } from "effect";
import { SqlError } from "effect/sql";

/**
 * Logs a failure that the caller can't act on, or a bug, so that a developer can
 * trace it. Messages and causes can quote private Records, so they stay out.
 */
export function logUnexpected<E>(operation: string, isExpected: (error: NoInfer<E>) => boolean) {
  return <A, R>(effect: Effect.Effect<A, E, R>) =>
    Effect.suspend(() => {
      const started = performance.now();
      return Effect.tapCause(effect, (cause) => {
        const details = describe(cause, isExpected);
        if (!details) return Effect.void;
        const durationMs = Math.round(performance.now() - started);
        return Effect.logError(`${operation} failed unexpectedly`).pipe(
          Effect.annotateLogs({ ...details, durationMs }),
        );
      });
    });
}

function describe<E>(cause: Cause.Cause<E>, isExpected: (error: E) => boolean) {
  const defect = Cause.findDefect(cause);
  if (Result.isSuccess(defect)) return describeDefect(defect.success);

  const error = Cause.findError(cause);
  if (Result.isFailure(error) || isExpected(error.success)) return undefined;
  return describeError(error.success);
}

function describeError(error: unknown) {
  if (error instanceof SqlError.SqlError) {
    const { _tag: kind, cause } = error.reason;
    const code = Predicate.hasProperty(cause, "code") && cause.code;
    const isSqlState = typeof code === "string" && /^[0-9A-Z]{5}$/.test(code);
    return { error: kind, ...(isSqlState && { sqlState: code }) };
  }
  const tag = Predicate.hasProperty(error, "_tag") && error["_tag"];
  return { error: typeof tag === "string" ? tag : typeof error };
}

function describeDefect(defect: unknown) {
  if (!(defect instanceof Error)) return describeError(defect);
  // The stack starts with the message, which can span several lines.
  const frames = defect.stack?.replace(defect.message, "").split("\n") ?? [];
  const thrownAt = frames.find((line) => /^\s+at .*:\d+:\d+\)?$/.test(line))?.trim();
  return { error: defect.name, ...(thrownAt && { thrownAt }) };
}
