import { createServer } from "node:http";
import { NodeHttpServer } from "@effect/platform-node";
import { Context, Effect, Exit, Layer, Scope } from "effect";
import { HttpRouter, HttpServer } from "effect/http";
import type { Page } from "playwright";
import { vi } from "vite-plus/test";
import type {
  Comparison,
  Difference,
  Moment,
  QuestionInvestigation,
  RecordContent,
  Review,
  SessionSummary,
  SourceSummary,
  WebData,
} from "./contract.ts";
import { browserAccess, builtPages, webRoutes } from "./index.ts";
import type { Pages } from "./pages.ts";

const at = (seconds: number) =>
  new Date(Date.parse("2026-12-26T09:00:00Z") + seconds * 1000).toISOString();

type Call = Extract<Moment, { kind: "call" }>;

const call = (position: number, overrides: Partial<Call>): Call => ({
  position,
  at: null,
  hidden: 0,
  kind: "call",
  server: "tracker",
  tool: "list_issues",
  failed: false,
  error: null,
  feedbackPosition: position + 1,
  ...overrides,
});

const said = (kind: "request" | "agent", position: number, seconds: number, text: string) =>
  ({ kind, position, at: at(seconds), text, hidden: 0, shortened: false }) satisfies Moment;

/** Two requests, with two failed calls and a hidden credential. */
export const moments: Moment[] = [
  said("request", 1, 0, "Fix the test."),
  said("agent", 2, 4, "I’ll look."),
  call(3, {
    at: at(65),
    tool: "search_issues",
    failed: true,
    error: "Unknown field “state”.",
  }),
  call(5, { at: at(70), hidden: 1 }),
  said("agent", 7, 80, "It’s fixed."),
  said("request", 8, 90, "Close it."),
  call(9, { at: at(95), tool: "close_issue", failed: true, error: "Not found" }),
  { kind: "omission", position: 11, at: at(99), hidden: 0 },
];

export const source: SourceSummary = {
  id: "fixed",
  title: "Fix the test.",
  agent: "claude",
  records: 12,
  servers: ["tracker"],
  calls: 3,
  failedCalls: 2,
  startedAt: at(0),
};

export const session = (overrides: Partial<SessionSummary> = {}): SessionSummary => ({
  id: "new",
  title: "Add a dark theme",
  agent: "codex",
  directory: "~/code/web",
  changedAt: at(0),
  imported: null,
  ...overrides,
});

export const review = (overrides: Partial<Review> = {}): Review => ({
  id: "review",
  workspace: "Acme",
  title: "Add a dark theme",
  agent: "codex",
  source: null,
  digest: "first",
  from: 1,
  added: 11,
  readers: [],
  exposed: [],
  moments,
  ...overrides,
});

/** Two of three Sources show its one Finding, and the third is gone. */
export const investigation = (
  overrides: Partial<QuestionInvestigation> = {},
): QuestionInvestigation => ({
  kind: "question",
  id: "looked",
  question: "Do agents look first?",
  analyst: "claude",
  progress: "finished",
  startedAt: at(0),
  sources: [
    { id: "fixed", records: 12, summary: source },
    { id: "gone", records: 7, summary: null },
    {
      id: "closed",
      records: 10,
      summary: { ...source, id: "closed", title: "Close it.", failedCalls: 0 },
    },
  ],
  underWay: null,
  checks: [],
  findings: [
    {
      title: "Agents guess the names of fields",
      summary: "Two agents guessed before they looked.",
      whatHappened: [
        {
          statement: "Two agents guessed a field.",
          cited: [
            { source: 1, records: [3, 4] },
            { source: 2, records: [6] },
          ],
        },
      ],
      exceptions: [{ statement: "One looked first.", cited: [{ source: 3, records: [5] }] }],
      whyItMatters: "Each guess costs a call.",
      whatMightHelp: "Name the fields in the error.",
    },
  ],
  ...overrides,
});

/** Fewer agents guess after a change: two of the two that could have, and then one of two. */
export const improvement = (overrides: Partial<Difference> = {}): Difference => ({
  effect: "improvement",
  title: "Fewer agents guess a field",
  summary: "One of two guessed, down from both.",
  situation: "When a field was unknown",
  before: { shown: 2, cameUp: 2, examined: 3 },
  after: { shown: 1, cameUp: 2, examined: 3 },
  sources: [
    { source: 1, shown: true, note: "Guessed twice", records: [3] },
    { source: 2, shown: true, note: "Guessed once", records: [6] },
    { source: 4, shown: false, note: "Used the named field", records: [3] },
    { source: 5, shown: true, note: "Guessed once", records: [9] },
  ],
  whatHappened: [
    {
      statement: "One used the field that the error named.",
      cited: [{ source: 4, records: [3, 4] }],
    },
  ],
  wasItTheChange: {
    explanation: "Probably. It repeated the name.",
    cited: [{ source: 4, records: [9] }],
  },
  whatWouldSettleIt: null,
  ...overrides,
});

const regression = improvement({
  effect: "regression",
  title: "More agents skip the search",
  before: { shown: 0, cameUp: 2, examined: 3 },
  after: { shown: 2, cameUp: 2, examined: 3 },
  whatHappened: [{ statement: "Two never searched.", cited: [{ source: 5, records: [5] }] }],
});

const later = (id: string, title: string) => ({
  id,
  records: 12,
  summary: { ...source, id, title },
  afterChange: true,
});

/** Checks what a change did to the Finding of `investigation`, against three later Sources. */
export const comparison = (
  differences: Difference[] = [improvement(), regression],
  overrides: Partial<Comparison> = {},
): Comparison => ({
  kind: "comparison",
  id: "compared",
  change: "The error names the field.",
  finding: { investigation: "looked", number: 1 },
  analyst: "claude",
  progress: "finished",
  startedAt: at(0),
  sources: [
    ...investigation().sources.map((before) => ({ ...before, afterChange: false })),
    later("next", "Find it again."),
    later("last", "Sort the list."),
    later("other", "Close the rest."),
  ],
  baselineRemoved: 0,
  underWay: null,
  differences,
  ...overrides,
});

const contents = async (positions: number[]) =>
  positions.map((position): RecordContent => ({
    position,
    kind: "action",
    format: "text",
    content: `Content of ${position}`,
    truncated: false,
  }));

/** One Workspace with one Source, and one session to import. */
export const sampleData = (overrides: Partial<WebData> = {}): WebData => ({
  workspaces: async () => [{ id: "acme", name: "Acme" }],
  createWorkspace: async (name) => ({ id: name, name }),
  sources: async () => [source],
  source: async (_workspace, id) =>
    ["fixed", "closed", "next", "last"].includes(id) ? { ...source, id, moments } : undefined,
  records: async (_workspace, _source, positions) => contents(positions),
  investigations: async () => {
    const { sources, findings, ...about } = investigation();
    return [{ ...about, sources: sources.length, findings: findings.length }];
  },
  investigation: async (_workspace, id) =>
    [investigation(), comparison()].find((saved) => saved.id === id),
  startInvestigation: async () => ({ id: "looked" }),
  startComparison: async () => ({ id: "compared" }),
  stopInvestigation: async () => undefined,
  deleteInvestigation: async () => undefined,
  sessions: async (_workspace, search) => ({
    sessions: [session()].filter(({ title }) => title?.includes(search)),
    unfinished: false,
    older: false,
  }),
  review: async () => review(),
  reviewedRecords: async (_review, positions) => contents(positions),
  keepReview: async () => true,
  confirm: async () => ({ source: source.id, added: 11 }),
  cancel: async () => undefined,
  ...overrides,
});

/** Serves the pages over sample data, and issues links that let a browser in. */
export async function servePages(
  data: WebData,
  pages: () => Effect.Effect<Pages, string, Scope.Scope> = builtPages,
) {
  const browsers = browserAccess();
  const scope = Scope.makeUnsafe();
  const start = Effect.gen(function* () {
    const routes = webRoutes({
      sentTo: (name, request) => request.headers["host"]?.startsWith(name) === true,
      fromOwnPages: () => true,
      browsers,
      pages: yield* pages(),
      data,
      openCommand: "friction open",
    });
    const http = NodeHttpServer.layer(createServer, { host: "127.0.0.1", port: 0 });
    const app = HttpRouter.serve(routes, { disableListenLog: true, disableLogger: true });
    const { address } = Context.get(
      yield* Layer.build(Layer.provideMerge(app, http)),
      HttpServer.HttpServer,
    );
    return new URL(HttpServer.formatAddress(address)).port;
  });
  const port = await Effect.runPromise(Scope.provide(start, scope));
  return {
    link: () => `http://${browsers.name}:${port}/open?ticket=${browsers.issueTicket()}`,
    [Symbol.asyncDispose]: () => Effect.runPromise(Scope.close(scope, Exit.void)),
  };
}

/** Waits until React runs the page, since a click before then does nothing. */
export const untilReady = (page: Page) =>
  vi.waitUntil(
    () =>
      page
        .locator("main")
        .evaluate((main) => Object.keys(main).some((key) => key.startsWith("__react"))),
    { timeout: 10_000 },
  );
