import {
  analystProducts,
  oldestCodex,
  sessionMinutes,
  type AnalysisRejected,
  type AnalystFailed,
  type AnalystName,
  type AnalystOutdated,
  type AnalystStopped,
  type AnalystTimedOut,
  type AnalystUnavailable,
  type SessionEnding,
} from "@friction/analysis/core";
import { longestQuestion, plainQuestion } from "@friction/investigations/core";
import { Effect, Match } from "effect";
import { customHome } from "@friction/agent-home";
import { unresolvedHome } from "../agent-home.ts";
import { cliCommand, parseOptions, shellQuote, type CliSettings } from "../commands.ts";
import { developerRequest, readResponse } from "../developer-client.ts";
import { displayFindings } from "../investigations/findings.ts";
import { Shown } from "../investigations/contract.ts";
import { counted, grouped, lines, sections, text } from "../output.ts";
import { agents } from "../setup/agents.ts";
import { sourceFailures, sourceId } from "../sources/client.ts";
import { notify } from "../terminal.ts";
import { readArguments, UsageError, type Usage } from "../usage.ts";
import { workspaceSelection } from "../workspaces/client.ts";
import {
  AnalysesFailure,
  analysesPath,
  type AnalysesRequest,
  mostSources,
  type NoSources,
  type TooMuchToAnalyze,
  Planned,
} from "./contract.ts";

export const analyzeUsage: Usage = [
  [
    "analyze <--codex|--claude> [<source-id>...] [--workspace <name>]",
    "Have your coding agent look for Findings",
  ],
  ["  --question <text>", "What the Analysis should answer"],
];

function chosenAnalyst(codex: boolean, claude: boolean): AnalystName {
  if (codex !== claude) return codex ? "codex" : "claude";
  throw new UsageError(
    codex
      ? "Choose one analyst: --codex or --claude."
      : "Choose the analyst that receives the Records: --codex or --claude.",
  );
}

function asked(question: string | undefined) {
  if (question === undefined) return undefined;
  if (question.trim() === "") throw new UsageError("Missing value for --question.");
  if (question.length > longestQuestion)
    throw new UsageError(`Ask in at most ${longestQuestion} characters.`);
  if (!plainQuestion.test(question))
    throw new UsageError("Ask without control characters. Line breaks and tabs are fine.");
  return question;
}

// Words after an unquoted question would otherwise be taken for Source IDs.
function named(given: string, question: string | undefined) {
  if (question !== undefined && !given.startsWith("src_"))
    throw new UsageError(
      `Unexpected argument "${given}" for analyze. Quote a question that contains spaces.`,
    );
  return sourceId(given);
}

function parse(args: readonly string[]) {
  const { positionals, values } = parseOptions(args, {
    workspace: { type: "string" },
    question: { type: "string" },
    codex: { type: "boolean", default: false },
    claude: { type: "boolean", default: false },
  });
  const question = asked(values.question);
  const sources = [...new Set(positionals.slice(1).map((given) => named(given, question)))];
  if (sources.length > mostSources) throw new UsageError(`Name at most ${mostSources} Sources.`);
  return {
    name: values.workspace,
    analyst: chosenAnalyst(values.codex, values.claude),
    chosen: {
      ...(sources.length > 0 && { sources }),
    },
    ...(question !== undefined && { question }),
  };
}

const unsaved = {
  some: "Friction couldn't save these Findings. Keep a copy of what you need.",
  none: "Friction couldn't save this Investigation.",
};

function display(settings: CliSettings, { workspace, investigation, removed }: typeof Shown.Type) {
  const isSaved = investigation.progress === "finished";
  // The analyst did finish, or there would be no answer.
  const answered = {
    workspace,
    removed,
    investigation: { ...investigation, progress: "finished" as const },
  };
  return sections([
    displayFindings(settings, answered),
    isSaved
      ? lines([
          text`Saved. Show it again with`,
          text`  ${cliCommand(settings)} investigations show ${investigation.id} --workspace=${shellQuote(workspace)}`,
        ])
      : text`${unsaved[investigation.findings.length > 0 ? "some" : "none"]}`,
  ]);
}

function sizes({ sources, largest }: TooMuchToAnalyze) {
  const shown = largest.map(({ id, characters }) => [id, grouped(characters)] as const);
  const width = Math.max(...shown.map(([, size]) => size.length));
  const smaller = sources - largest.length;
  return [
    ...shown.map(([id, size]) => text`  ${id}  ${size.padStart(width)} characters`),
    smaller > 0 && text`  and ${counted(smaller, "smaller Source")}`,
  ];
}

// Only the server sees why the analyst failed, and it keeps that to itself: it can quote Records.
const howToCheck = {
  codex: "Run codex on its own to check that it works and is signed in",
  claude:
    "Run claude on its own to check that it works and is signed in. On Linux its sandbox also needs bubblewrap and socat",
};

function howItEnded(ending: SessionEnding) {
  if (ending === "outputLimit") return "exceeded the output limit";
  return `failed (${ending === "invalidOutput" ? "invalid output" : `exit ${ending.exit}`})`;
}

const analystFailures = {
  AnalystUnavailable: ({ analyst }: AnalystUnavailable) =>
    `${analystProducts[analyst]} isn't installed where Friction's server runs. Install it and sign in, or choose the other analyst.`,
  AnalystOutdated: ({ analyst }: AnalystOutdated) =>
    `${analystProducts[analyst]} is older than ${oldestCodex}, the first version Friction can keep away from your other files. Update it, or choose the other analyst.`,
  AnalystTimedOut: ({ analyst }: AnalystTimedOut) =>
    `${analystProducts[analyst]} didn't finish within the ${sessionMinutes} minutes that each of its two sessions gets, so Friction stopped it. Name fewer Sources or ask a narrower question.`,
  AnalystStopped: ({ analyst }: AnalystStopped) =>
    `Something outside Friction ended ${analystProducts[analyst]} before it finished, as the system does when memory runs out. Run the Analysis again, and name fewer Sources if it happens again.`,
  AnalystFailed: ({ analyst, ending }: AnalystFailed) =>
    text`${agents[analyst].name} analysis ${howItEnded(ending)}. ${howToCheck[analyst]}, then run the Analysis again.`,
  AnalysisRejected: ({ analyst }: AnalysisRejected) =>
    `${analystProducts[analyst]} returned an Analysis that Friction can't accept: it cites a Record it wasn't given, or doesn't have the expected form. Run the Analysis again.`,
};

function failures(settings: CliSettings, analyst: AnalystName, sourcesNamed: number) {
  return {
    ...sourceFailures(settings),
    ...analystFailures,
    UnreadableRecord: () =>
      "This version of Friction can't read one of the saved Records. Update Friction, or analyze one Source at a time to find it, then remove that Source and import the session again.",
    NoSources: ({ workspace }: NoSources) =>
      lines([
        text`No Sources in Workspace ${workspace}. Import a session first`,
        text`  ${cliCommand(settings)} import <codex|claude> --workspace=${shellQuote(workspace)}`,
      ]),
    TooMuchToAnalyze: (refusal: TooMuchToAnalyze) =>
      sourcesNamed === 1
        ? text`This Source holds ${grouped(refusal.characters)} characters of Records. One Analysis can examine ${grouped(refusal.limit)}, and Friction can't analyze part of a Source yet.`
        : lines([
            text`These Sources hold ${grouped(refusal.characters)} characters of Records, and one Analysis can examine ${grouped(refusal.limit)}.`,
            ...sizes(refusal),
            text`Name fewer of them`,
            text`  ${cliCommand(settings)} analyze --${analyst} <source-id>...`,
          ]),
    AnotherUnderWay: () =>
      "Another Investigation is under way in this Workspace. Wait for it, or stop it in the browser.",
    InvestigationCancelled: () =>
      "This Analysis was stopped in the browser. Nothing it found was kept.",
  };
}

// Both sessions at their limit, and a minute to read the Records and to stop.
const longestMinutes = 2 * sessionMinutes + 1;

// The server answered when it planned the Analysis, and it ends an Analysis that nobody waits for.
const tookTooLong = `The Analysis didn't finish within ${longestMinutes} minutes, so the CLI stopped waiting and Friction ended it. Run it again with fewer Sources or a narrower question.`;

export const analyzeCommand = Effect.fn(function* (
  settings: CliSettings,
  cwd: string,
  args: readonly string[],
) {
  const { name, analyst, chosen, question } = yield* readArguments(analyzeUsage, () => parse(args));
  const selection = yield* workspaceSelection(cwd, name);
  const home = yield* Effect.try({
    try: () => customHome(analyst),
    catch: () => unresolvedHome(analyst),
  });
  const explained = failures(settings, analyst, chosen.sources?.length ?? 0);
  const send = (request: AnalysesRequest, patience?: { timeoutMs: number; overdue: string }) =>
    developerRequest(settings, analysesPath, request, {
      failure: AnalysesFailure,
      explain: Match.valueTags(explained),
      ...patience,
    });

  const plan = yield* readResponse(Planned, yield* send({ action: "plan", selection, ...chosen }));
  yield* notify(
    text`${analystProducts[analyst]} will send the ${counted(plan.records, "masked Record")} of ${counted(plan.sources, "Source")} in Workspace ${plan.workspace} to its provider under your account. An Analysis can take several minutes.`,
  );

  const request = {
    action: "analyze" as const,
    selection,
    ...chosen,
    analyst,
    ...(question !== undefined && { question }),
    ...(home !== undefined && { agentHome: home }),
  };
  const response = yield* send(request, {
    timeoutMs: longestMinutes * 60_000,
    overdue: tookTooLong,
  });
  return display(settings, yield* readResponse(Shown, response));
});
