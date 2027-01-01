import type { WorkspaceDeveloper } from "@friction/access";
import { customHome, type HomeUnresolved } from "@friction/agent-home";
import type { TooMuchToAnalyze } from "@friction/analysis/core";
import {
  deleteInvestigation,
  listInvestigations,
  readInvestigationAndChecks,
  startComparison,
  startInvestigation,
  stopInvestigation,
} from "@friction/investigations";
import { Change, FindingMissing, InvestigationId, Question } from "@friction/investigations/core";
import { sourceSummaries } from "@friction/sources";
import { SourceId } from "@friction/sources/core";
import { resolveWorkspace } from "@friction/workspaces";
import { Effect, Schema } from "effect";
import type { SqlClient } from "effect/sql";
import type { Asked, Tried } from "../contract.ts";
import { numbered } from "./numbered.ts";
import { findWorkspace, named, type Runners } from "./operations.ts";
import { ChangeUnusable, QuestionUnusable, TooManyRecords, TooManyToCompare } from "./problems.ts";

const isSourceId = Schema.is(SourceId);
const isInvestigationId = Schema.is(InvestigationId);
const isQuestion = Schema.is(Question);
const isChange = Schema.is(Change);

export const investigationData = (runners: Runners, hidden: readonly string[]) => ({
  ...savedData(runners),
  ...analysisData(runners, hidden),
});

function savedData({ read, readOrExplain, answer }: Runners) {
  return {
    investigations: (workspace: string) =>
      read("investigations", (developer) =>
        Effect.gen(function* () {
          const found = yield* findWorkspace(developer, workspace);
          if (!found) return undefined;
          return yield* listInvestigations(developer.in(found.id));
        }),
      ),
    investigation: (workspace: string, id: string) =>
      readOrExplain("investigation", (developer) =>
        Effect.gen(function* () {
          const found = yield* findWorkspace(developer, workspace);
          if (!found || !isInvestigationId(id)) return undefined;
          const workspaceDeveloper = developer.in(found.id);
          const saved = yield* readInvestigationAndChecks(workspaceDeveloper, id);
          if (!saved) return undefined;
          const present = yield* sourceSummaries(
            workspaceDeveloper,
            saved.investigation.sources.map((source) => source.id),
          );
          return numbered(saved.investigation, present, saved.checks);
        }),
      ),
    deleteInvestigation: (workspace: string, id: string) =>
      answer("deleteInvestigation", (developer) =>
        Effect.gen(function* () {
          const found = yield* findWorkspace(developer, workspace);
          if (!found || !isInvestigationId(id)) return undefined;
          yield* deleteInvestigation(developer.in(found.id), id);
          return undefined;
        }),
      ),
  };
}

/** What a person asked, as an analyst gets it. */
const requested = Effect.fn(function* ({ question, sources, analyst }: Asked) {
  if (question !== null && !isQuestion(question)) return yield* Effect.fail(new QuestionUnusable());
  return {
    question: question ?? undefined,
    sources: sources.filter(isSourceId),
    analyst,
    agentHome: yield* customHome(analyst),
  };
});

/** What a person changed, as an analyst gets it. */
const attempted = Effect.fn(function* ({ investigation, finding, change, after, analyst }: Tried) {
  if (!isChange(change)) return yield* Effect.fail(new ChangeUnusable());
  if (!isInvestigationId(investigation)) return yield* Effect.fail(new FindingMissing());
  return {
    finding: { investigation, number: finding },
    change,
    after: after.filter(isSourceId),
    analyst,
    agentHome: yield* customHome(analyst),
  };
});

/** Names the largest Source, which only the server can tell. */
const tooManyRecords = Effect.fn(function* (
  { characters, limit, sources, largest: [first] }: TooMuchToAnalyze,
  developer: WorkspaceDeveloper,
) {
  const [source] = yield* sourceSummaries(developer, first ? [first.id] : []);
  const largest = { title: source?.title ?? null, characters: first?.characters ?? 0 };
  return yield* Effect.fail(new TooManyRecords({ characters, limit, sources, largest }));
});

type Starting = ReturnType<typeof startComparison> | ReturnType<typeof startInvestigation>;
type Unusable = ChangeUnusable | HomeUnresolved | QuestionUnusable | TooManyToCompare;

function analysisData({ answer }: Runners, hidden: readonly string[]) {
  /** Starts an analyst, and says what a person can do if it didn't. */
  const starting = (
    name: string,
    workspace: string,
    start: (
      workspaceDeveloper: WorkspaceDeveloper,
    ) => Effect.Effect<InvestigationId, Unusable | Effect.Error<Starting>, SqlClient.SqlClient>,
  ) =>
    answer(name, (developer) =>
      Effect.gen(function* () {
        const found = yield* resolveWorkspace(developer, named(workspace));
        const workspaceDeveloper = developer.in(found.id);
        const id = yield* start(workspaceDeveloper).pipe(
          Effect.catchTag("TooMuchToAnalyze", (refusal) =>
            tooManyRecords(refusal, workspaceDeveloper),
          ),
        );
        return { id };
      }),
    );
  return {
    startInvestigation: (workspace: string, asked: Asked) =>
      starting("startInvestigation", workspace, (workspaceDeveloper) =>
        Effect.flatMap(requested(asked), (request) =>
          startInvestigation(workspaceDeveloper, { ...request, hidden }),
        ),
      ),
    startComparison: (workspace: string, tried: Tried) =>
      starting("startComparison", workspace, (workspaceDeveloper) =>
        Effect.flatMap(attempted(tried), (request) =>
          startComparison(workspaceDeveloper, { ...request, hidden }).pipe(
            Effect.catchTag("TooMuchToAnalyze", ({ characters, limit }) =>
              Effect.fail(new TooManyToCompare({ characters, limit })),
            ),
          ),
        ),
      ),
    stopInvestigation: (workspace: string, id: string) =>
      answer("stopInvestigation", (developer) =>
        Effect.gen(function* () {
          const found = yield* findWorkspace(developer, workspace);
          if (!found || !isInvestigationId(id)) return undefined;
          yield* stopInvestigation(developer.in(found.id), id);
          return undefined;
        }),
      ),
  };
}
