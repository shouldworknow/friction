import {
  analystProducts,
  oldestCodex,
  sessionMinutes,
  type AnalystFailed,
  type AnalystName,
  type SessionFinding,
} from "@friction/analysis/core";
import { parseRecordRef } from "@friction/sources/core";
import { Effect, Match } from "effect";
import { customHome } from "@friction/agent-home";
import { unresolvedHome } from "../agent-home.ts";
import { cliCommand, parseOptions, shellQuote, type CliSettings } from "../commands.ts";
import { developerRequest, readResponse } from "../developer-client.ts";
import { grouped, lines, sections, text } from "../output.ts";
import { sourceFailures, sourceId } from "../sources/client.ts";
import { notify } from "../terminal.ts";
import { readArguments, UsageError, type Usage } from "../usage.ts";
import { workspaceSelection } from "../workspaces/client.ts";
import {
  AnalysesFailure,
  analysesPath,
  type AnalysesRequest,
  Analyzed,
  longestQuestion,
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

const counted = (count: number, one: string) => `${count} ${count === 1 ? one : `${one}s`}`;

type Analysis = typeof Analyzed.Type;

// The analyst wrote these words after reading recorded text, so none of them is trusted.
const prose = (indent: string, said: string) =>
  lines(said.split("\n").map((line) => text`${indent}${line}`));

// A Claim about every turn cites dozens of Records. One line per Source keeps the Claims in view.
function citations(evidence: readonly string[]) {
  const positions = new Map<string, Set<number>>();
  const others = new Set<string>();
  for (const ref of evidence) {
    const cited = parseRecordRef(ref);
    if (!cited) others.add(ref);
    else positions.set(cited.id, (positions.get(cited.id) ?? new Set()).add(cited.position));
  }
  return [
    ...[...positions].map(([id, cited]) => {
      const [first, ...rest] = [...cited].toSorted((a, b) => a - b);
      return text`     ${id}.R${first ?? ""}${rest.map((position) => ` R${position}`).join("")}`;
    }),
    ...[...others].map((ref) => text`     ${ref}`),
  ];
}

const claims = (made: SessionFinding["whatHappened"]) =>
  made.flatMap(({ statement, evidence }) => [prose("   ", statement), ...citations(evidence)]);

function finding(found: SessionFinding, index: number) {
  const { title, whatHappened, exceptions, whyItMatters, whatMightHelp } = found;
  return sections([
    lines([text`${index + 1}. ${title.replaceAll("\n", " ")}`, ...claims(whatHappened)]),
    exceptions.length > 0 && lines([text`   Exceptions`, ...claims(exceptions)]),
    lines([text`   Why it matters (interpretation)`, prose("   ", whyItMatters)]),
    whatMightHelp !== null &&
      lines([text`   What might help (suggestion)`, prose("   ", whatMightHelp)]),
  ]);
}

function display(settings: CliSettings, analysis: Analysis) {
  const { workspace, analyst, sources, records, findings } = analysis;
  const heading = text`Analysis by ${analyst} · Workspace ${workspace} · ${counted(sources, "Source")} · ${counted(records, "Record")}`;
  if (findings.length === 0)
    return sections([heading, text`The analyst found nothing worth bringing to your attention.`]);
  return sections([
    heading,
    ...findings.map(finding),
    lines([
      text`Open the Records that a line cites with`,
      text`  ${cliCommand(settings)} sources show <source-id>.R<position> [R<position>...] --workspace=${shellQuote(workspace)}`,
    ]),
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

function failures(settings: CliSettings, analyst: AnalystName, sourcesNamed: number) {
  const product = analystProducts[analyst];
  return {
    ...sourceFailures(settings),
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
    AnalystUnavailable: () =>
      `${product} isn't installed where Friction's server runs. Install it and sign in, or choose the other analyst.`,
    AnalystOutdated: () =>
      `${product} is older than ${oldestCodex}, the first version Friction can keep away from your other files. Update it, or choose the other analyst.`,
    AnalystTimedOut: () =>
      `${product} didn't finish within the ${sessionMinutes} minutes that each of its two sessions gets, so Friction stopped it. Name fewer Sources or ask a narrower question.`,
    AnalystStopped: () =>
      `Something outside Friction ended ${product} before it finished, as the system does when memory runs out. Run the Analysis again, and name fewer Sources if it happens again.`,
    AnalystFailed: ({ message }: AnalystFailed) =>
      text`${message.replace(/\.$/, "")}. ${howToCheck[analyst]}, then run the Analysis again.`,
    AnalysisRejected: () =>
      `${product} returned an Analysis that Friction can't accept: it cites a Record it wasn't given, or doesn't have the expected form. Run the Analysis again.`,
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
  return display(settings, yield* readResponse(Analyzed, response));
});
