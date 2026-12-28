import type { DeveloperAuthorization } from "@friction/access";
import { readSources } from "@friction/sources";
import type { SourceId, SourcesTooLarge } from "@friction/sources/core";
import { Effect } from "effect";
import type { AnalysisPhase, AnalystName } from "../core/analysts.ts";
import {
  AnalysisRejected,
  AnalystFailed,
  AnalystOutdated,
  AnalystStopped,
  AnalystTimedOut,
  AnalystUnavailable,
  NothingToAnalyze,
  TooMuchToAnalyze,
} from "../core/errors.ts";
import type { AnalysisInput } from "../core/analysis.ts";
import type { Checked, Sides } from "../core/comparison.ts";
import { sessionsAnalysis, sessionsComparison, type ImportedSession } from "../core/sessions.ts";
import { SessionFailure } from "../integrations/analyst-process.ts";
import { analysts } from "./analysts.ts";
import { analyze, InvalidAnalysis } from "./analyze.ts";

type Permission = DeveloperAuthorization<"sources.read">;
type Chosen = readonly SourceId[] | undefined;

// About twice the largest set of Records the analyst has been checked with. Each of its two
// sessions has a time limit, so more than it can search would only fail later.
const mostCharacters = 1_000_000;

// A Workspace can hold thousands of Sources. The largest few decide which ones to leave out.
const sizesShown = 10;

function tooMuch({ sources }: SourcesTooLarge) {
  return new TooMuchToAnalyze({
    characters: sources.reduce((sum, source) => sum + source.characters, 0),
    limit: mostCharacters,
    sources: sources.length,
    largest: sources.toSorted((a, b) => b.characters - a.characters).slice(0, sizesShown),
  });
}

/**
 * What the named Sources hold, or every Source of the Workspace, for `analyzeSessions`. A Source
 * counts up to its position in `ends`, or in full without one.
 */
export const sessionsToAnalyze = Effect.fn(function* (
  permission: Permission,
  sources: Chosen,
  ends?: ReadonlyMap<SourceId, number>,
) {
  const sessions = yield* readSources(permission, sources, {
    maxCharacters: mostCharacters,
    ends,
  }).pipe(Effect.catchTag("SourcesTooLarge", (refusal) => Effect.fail(tooMuch(refusal))));
  if (sessions.length === 0) return yield* Effect.fail(new NothingToAnalyze());
  return sessions;
});

function extent(sessions: readonly ImportedSession[]) {
  const records = sessions.reduce((count, session) => count + session.records.length, 0);
  return { sources: sessions.length, records };
}

/** What an Analysis of these Sources would send to its analyst. Nothing is sent yet. */
export const planSessionsAnalysis = Effect.fn(function* (permission: Permission, sources: Chosen) {
  return extent(yield* sessionsToAnalyze(permission, sources));
});

function analystError(analyst: AnalystName, reason: SessionFailure["reason"]) {
  if (reason === "missing") return new AnalystUnavailable({ analyst });
  if (reason === "outdated") return new AnalystOutdated({ analyst });
  if (reason === "timedOut") return new AnalystTimedOut({ analyst });
  if (reason === "stopped") return new AnalystStopped({ analyst });
  return new AnalystFailed({ analyst, ending: reason });
}

// Anything else is a fault in Friction, and its cause can quote the Records.
function refused(
  analyst: AnalystName,
  error: Error,
): Effect.Effect<never, AnalysisRejected | ReturnType<typeof analystError>> {
  if (error instanceof InvalidAnalysis) return Effect.fail(new AnalysisRejected({ analyst }));
  if (!(error instanceof SessionFailure)) return Effect.die(error);
  return Effect.fail(analystError(analyst, error.reason));
}

type Request = {
  readonly analyst: AnalystName;
  /** Where the developer's coding agent keeps its sign-in, unless that is its default home. */
  readonly agentHome: string | undefined;
  /** Files of the caller's own that the analyst must not read. */
  readonly hidden: readonly string[];
  /** Hears which phase of the Analysis begins. By then, its Records were sent to the analyst. */
  readonly onPhase?: ((phase: AnalysisPhase) => void) | undefined;
};

/** Runs a session to its end. An interruption waits until the session has stopped. */
const untilSettled = <A>(session: (signal: AbortSignal) => Promise<A>) =>
  Effect.callback<A, Error>((resume, signal) => {
    const settled = session(signal).then(
      (answer) => resume(Effect.succeed(answer)),
      (error: unknown) =>
        resume(Effect.fail(error instanceof Error ? error : new Error("The analyst failed."))),
    );
    return Effect.promise(() => settled);
  });

const ask = <Analysis>(
  input: AnalysisInput<Analysis>,
  { analyst, agentHome, hidden, onPhase }: Request,
) =>
  untilSettled((signal) =>
    analyze(input, analysts[analyst], {
      signIn: { home: agentHome },
      hidden,
      signal,
      onPhase,
    }),
  ).pipe(
    Effect.map(({ analysis }) => analysis),
    Effect.catch((error) => refused(analyst, error)),
  );

/**
 * Sends the masked Records of imported sessions to the analyst under the developer's own
 * account, and returns its checked Findings. Nothing is saved. Stops the analyst if interrupted.
 */
export const analyzeSessions = Effect.fn(function* (
  sessions: readonly ImportedSession[],
  { question, ...request }: Request & { readonly question: string | undefined },
) {
  return (yield* ask(sessionsAnalysis(sessions, question), request)).findings;
});

/** Like `analyzeSessions`, but asks what a Change did to a Finding, and what else differs. */
export const compareSessions = Effect.fn(function* (
  sessions: Sides<ImportedSession>,
  { finding, change, ...request }: Request & Checked,
) {
  return yield* ask(sessionsComparison(sessions, { finding, change }), request);
});
