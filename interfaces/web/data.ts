import type { AsDeveloper, DeveloperAuthorization, DeveloperPermissions } from "@friction/access";
import type { TooMuchToAnalyze } from "@friction/analysis/core";
import type { PermissionRefused } from "@friction/access/core";
import { agentHome, customHome, homeVariable } from "@friction/agent-home";
import { logUnexpected } from "@friction/diagnostics";
import type { openSessionImports } from "@friction/ingestion";
import type { NoSuchAddition } from "@friction/ingestion/core";
import {
  deleteInvestigation,
  listComparisons,
  listInvestigations,
  readInvestigation,
  startComparison,
  startInvestigation,
  stopInvestigation,
} from "@friction/investigations";
import { Change, FindingMissing, InvestigationId, Question } from "@friction/investigations/core";
import { readRecordsAt, sourceSummaries, sourceTimeline } from "@friction/sources";
import { SourceId, type SourceType } from "@friction/sources/core";
import { createWorkspace, listWorkspaces, resolveWorkspace } from "@friction/workspaces";
import { Effect, Schema } from "effect";
import type { SqlClient, SqlError } from "effect/sql";
import type { Agent, Asked, Problem, Tried, WebData } from "./contract.ts";
import { numbered } from "./investigations.ts";
import {
  AnalystMissing,
  AnalystTooOld,
  ChangeUnusable,
  explain,
  type Explained,
  HomeUnresolved,
  isExplained,
  QuestionUnusable,
  TooManyRecords,
  TooManyToCompare,
  reviewEnded,
  SessionDiffers,
  unexpected,
} from "./problems.ts";

interface Options {
  /** Gives each call the developer's authority. The caller lets the browser in first. */
  asDeveloper: AsDeveloper;
  imports: Imports;
  /** Files of the server's own that no analyst may read. */
  hidden: readonly string[];
}
type Imports = Effect.Success<ReturnType<typeof openSessionImports>>;
type Unexpected = NoSuchAddition | PermissionRefused | SqlError.SqlError | Schema.SchemaError;
type Operation<A> = (
  developer: DeveloperPermissions,
) => Effect.Effect<A, Explained | Unexpected, SqlClient.SqlClient>;

const recordsAtOnce = 20;
const isSourceId = Schema.is(SourceId);
const isInvestigationId = Schema.is(InvestigationId);
const isQuestion = Schema.is(Question);
const isChange = Schema.is(Change);

const named = (name: string) => ({ type: "name", name }) as const;
const authorizeImport = (developer: DeveloperPermissions) => (id: string) =>
  developer.authorize("ingestion.importSession", id);

/** A Workspace that a page's address names, or nothing when there's none. */
const find = (developer: DeveloperPermissions, name: string) =>
  resolveWorkspace(developer.installation("workspaces.resolve"), named(name)).pipe(
    Effect.catchTag(["WorkspaceUnknown", "InvalidWorkspaceName"], () => Effect.succeed(undefined)),
  );

const opened = (positions: readonly number[]) =>
  positions
    .filter((position) => Number.isSafeInteger(position) && position > 0)
    .slice(0, recordsAtOnce);

const resolved = <Home>(agent: SourceType, home: (agent: SourceType) => Home) =>
  Effect.try({
    try: () => home(agent),
    catch: () => new HomeUnresolved({ variable: homeVariable(agent) }),
  });

const homeOf = (agent: SourceType) => resolved(agent, agentHome);

/** What the pages read and change, for a browser that was let in. */
export const webData = Effect.fn(function* ({ asDeveloper, imports, hidden }: Options) {
  const services = yield* Effect.context<SqlClient.SqlClient>();
  const runners = {
    /** Rejects with a message that's safe to show. */
    read: <A>(name: string, operation: Operation<A>) =>
      worded(name, asDeveloper(operation)).pipe(
        Effect.mapError((problem) => new Error(problem)),
        Effect.runPromiseWith(services),
      ),
    /** Answers with what the person can do about a failure. */
    answer: <A>(name: string, operation: Operation<A>) =>
      worded(name, asDeveloper(operation)).pipe(
        Effect.catch((problem) => Effect.succeed({ problem })),
        Effect.runPromiseWith(services),
      ),
  };
  const data: WebData = {
    ...workspaceData(runners),
    ...sourceData(runners),
    ...investigationData(runners),
    ...analysisData(runners, hidden),
    ...sessionData(runners, imports),
    ...reviewData(runners, imports),
  };
  return data;
});

/** Logs a failure that nobody can act on, and puts every failure into words. */
function worded<A, R>(name: string, effect: Effect.Effect<A, Explained | Unexpected, R>) {
  return effect.pipe(
    logUnexpected(`web.${name}`, isExplained),
    Effect.mapError((error) => (isExplained(error) ? explain(error) : unexpected)),
    Effect.catchDefect(() => Effect.fail(unexpected)),
  );
}

interface Runners {
  read: <A>(name: string, operation: Operation<A>) => Promise<A>;
  answer: <A>(name: string, operation: Operation<A>) => Promise<A | Problem>;
}

function workspaceData({ read, answer }: Runners) {
  return {
    workspaces: () =>
      read("workspaces", (developer) =>
        Effect.map(listWorkspaces(developer.installation("workspaces.list")), (all) => [...all]),
      ),
    createWorkspace: (name: string) =>
      answer("createWorkspace", (developer) =>
        createWorkspace(developer.installation("workspaces.create"), name),
      ),
  };
}

function sourceData({ read }: Runners) {
  return {
    sources: (workspace: string) =>
      read("sources", (developer) =>
        Effect.gen(function* () {
          const found = yield* find(developer, workspace);
          if (!found) return undefined;
          return yield* sourceSummaries(developer.authorize("sources.list", found.id));
        }),
      ),
    source: (workspace: string, source: string) =>
      read("source", (developer) =>
        Effect.gen(function* () {
          const found = yield* find(developer, workspace);
          if (!found || !isSourceId(source)) return undefined;
          return yield* sourceTimeline(developer.authorize("sources.read", found.id), source);
        }),
      ),
    records: (workspace: string, source: string, positions: number[]) =>
      read("records", (developer) =>
        Effect.gen(function* () {
          const found = yield* find(developer, workspace);
          if (!found || !isSourceId(source)) return [];
          const permission = developer.authorize("sources.read", found.id);
          return yield* readRecordsAt(permission, source, opened(positions));
        }),
      ),
  };
}

function investigationData({ read, answer }: Runners) {
  return {
    investigations: (workspace: string) =>
      read("investigations", (developer) =>
        Effect.gen(function* () {
          const found = yield* find(developer, workspace);
          if (!found) return undefined;
          return yield* listInvestigations(developer.authorize("investigations.list", found.id));
        }),
      ),
    investigation: (workspace: string, id: string) =>
      read("investigation", (developer) =>
        Effect.gen(function* () {
          const found = yield* find(developer, workspace);
          if (!found || !isInvestigationId(id)) return undefined;
          const permission = developer.authorize("investigations.read", found.id);
          const investigation = yield* readInvestigation(permission, id);
          if (!investigation) return undefined;
          const present = yield* sourceSummaries(developer.authorize("sources.list", found.id));
          return numbered(investigation, present, yield* listComparisons(permission, id));
        }),
      ),
    deleteInvestigation: (workspace: string, id: string) =>
      answer("deleteInvestigation", (developer) =>
        Effect.gen(function* () {
          const found = yield* find(developer, workspace);
          if (!found || !isInvestigationId(id)) return undefined;
          yield* deleteInvestigation(developer.authorize("investigations.delete", found.id), id);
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
    agentHome: yield* resolved(analyst, customHome),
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
    agentHome: yield* resolved(analyst, customHome),
  };
});

/** Names the largest Source, which only the server can tell. */
const tooManyRecords = Effect.fn(function* (
  { characters, limit, sources, largest: [first] }: TooMuchToAnalyze,
  permission: DeveloperAuthorization<"sources.list">,
) {
  const present = yield* sourceSummaries(permission);
  const title = present.find(({ id }) => id === first?.id)?.title ?? null;
  const largest = { title, characters: first?.characters ?? 0 };
  return yield* Effect.fail(new TooManyRecords({ characters, limit, sources, largest }));
});

const permissionsIn = (developer: DeveloperPermissions, workspaceId: string) => ({
  read: developer.authorize("sources.read", workspaceId),
  list: developer.authorize("sources.list", workspaceId),
  investigate: developer.authorize("investigations.start", workspaceId),
});
type Starting = ReturnType<typeof startComparison> | ReturnType<typeof startInvestigation>;
type Unusable = ChangeUnusable | HomeUnresolved | QuestionUnusable | TooManyToCompare;

function analysisData({ answer }: Runners, hidden: readonly string[]) {
  /** Starts an analyst, and says what a person can do if it didn't. */
  const starting = (
    name: string,
    [workspace, analyst]: [string, Agent],
    start: (
      permissions: ReturnType<typeof permissionsIn>,
    ) => Effect.Effect<InvestigationId, Unusable | Effect.Error<Starting>, SqlClient.SqlClient>,
  ) =>
    answer(name, (developer) =>
      Effect.gen(function* () {
        const resolution = developer.installation("workspaces.resolve");
        const found = yield* resolveWorkspace(resolution, named(workspace));
        const permissions = permissionsIn(developer, found.id);
        const id = yield* start(permissions).pipe(
          Effect.catchTags({
            AnalystUnavailable: () => Effect.fail(new AnalystMissing({ analyst })),
            AnalystOutdated: () => Effect.fail(new AnalystTooOld({ analyst })),
            TooMuchToAnalyze: (refusal) => tooManyRecords(refusal, permissions.list),
          }),
        );
        return { id };
      }),
    );
  return {
    startInvestigation: (workspace: string, asked: Asked) =>
      starting("startInvestigation", [workspace, asked.analyst], (permissions) =>
        Effect.flatMap(requested(asked), (request) =>
          startInvestigation(permissions, { ...request, hidden }),
        ),
      ),
    startComparison: (workspace: string, tried: Tried) =>
      starting("startComparison", [workspace, tried.analyst], (permissions) =>
        Effect.flatMap(attempted(tried), (request) =>
          startComparison(permissions, { ...request, hidden }).pipe(
            Effect.catchTag("TooMuchToAnalyze", ({ characters, limit }) =>
              Effect.fail(new TooManyToCompare({ characters, limit })),
            ),
          ),
        ),
      ),
    stopInvestigation: (workspace: string, id: string) =>
      answer("stopInvestigation", (developer) =>
        Effect.gen(function* () {
          const found = yield* find(developer, workspace);
          if (!found || !isInvestigationId(id)) return undefined;
          yield* stopInvestigation(developer.authorize("investigations.stop", found.id), id);
          return undefined;
        }),
      ),
  };
}

function sessionData({ answer }: Runners, { everywhere }: Imports) {
  return {
    sessions: (workspace: string, search: string) =>
      answer("sessions", (developer) =>
        Effect.gen(function* () {
          const homes = yield* Effect.all({ claude: homeOf("claude"), codex: homeOf("codex") });
          const resolution = developer.installation("workspaces.resolve");
          const authorize = authorizeImport(developer);
          return yield* everywhere.list(resolution, authorize, named(workspace), homes, search);
        }),
      ),
    review: (workspace: string, session: string) =>
      answer("review", (developer) =>
        Effect.gen(function* () {
          const resolution = developer.installation("workspaces.resolve");
          const authorize = authorizeImport(developer);
          const review = yield* everywhere.review(resolution, authorize, named(workspace), session);
          if (review.outcome === "conflict") return yield* Effect.fail(new SessionDiffers());
          const added = review.moments.filter(({ position }) => position >= review.from);
          return {
            id: review.previewId,
            workspace: review.workspace,
            title: review.title,
            agent: review.agent,
            source: review.sourceId,
            digest: review.digest,
            from: review.from,
            added: review.added,
            hiddenCredentials: added.reduce((sum, { hidden }) => sum + hidden, 0),
            readers: review.clients,
            exposed: review.disclosureRefs,
            moments: review.moments,
          };
        }),
      ),
  };
}

function reviewData({ read, answer }: Runners, { everywhere, review: handle }: Imports) {
  return {
    reviewedRecords: (previewId: string, positions: number[]) =>
      answer("reviewedRecords", (developer) =>
        everywhere
          .read(authorizeImport(developer), previewId, opened(positions))
          .pipe(
            Effect.catchTag("PreviewUnavailable", () => Effect.succeed({ problem: reviewEnded })),
          ),
      ),
    keepReview: (previewId: string) =>
      read("keepReview", (developer) =>
        handle(authorizeImport(developer), { action: "continue", previewId }).pipe(
          Effect.as(true),
          Effect.catchTag("PreviewUnavailable", () => Effect.succeed(false)),
        ),
      ),
    confirm: (previewId: string) =>
      answer("confirm", (developer) =>
        everywhere
          .confirm(authorizeImport(developer), previewId)
          .pipe(Effect.map(({ sourceId, added }) => ({ source: sourceId, added }))),
      ),
    cancel: (previewId: string) =>
      read("cancel", (developer) =>
        handle(authorizeImport(developer), { action: "cancel", previewId }).pipe(
          Effect.catchTag("PreviewUnavailable", () => Effect.void),
          Effect.asVoid,
        ),
      ),
  };
}
