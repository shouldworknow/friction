import { analystProducts } from "@friction/analysis/core";
import {
  InvestigationId,
  type Investigation,
  type InvestigationSummary,
} from "@friction/investigations/core";
import { Effect, Match, Schema } from "effect";
import { cliCommand, shellQuote, type CliSettings } from "../commands.ts";
import { developerRequest, readResponse } from "../developer-client.ts";
import { counted, indent, inline, lines, sections, text } from "../output.ts";
import { interactiveTerminal, terminal, type Ask } from "../terminal.ts";
import { chooseAction, noMore, readArguments, required, UsageError, type Usage } from "../usage.ts";
import { workspaceArgs, workspaceFailures, workspaceSelection } from "../workspaces/client.ts";
import {
  Deleted,
  InvestigationsFailure,
  investigationsPath,
  type InvestigationMissing,
  type InvestigationsRequest,
  Listed,
  Shown,
} from "./contract.ts";
import { displayFindings } from "./findings.ts";

export const investigationsUsage: Usage = [
  ["investigations list [--workspace <name>]", "List saved Investigations"],
  ["investigations show <investigation-id> [--workspace <name>]", "Show its Findings"],
  ["investigations delete <investigation-id> [--workspace <name>]", "Delete it and its Findings"],
];

function investigationId(given: string) {
  if (Schema.is(InvestigationId)(given)) return given;
  throw new UsageError(
    `Invalid Investigation ID "${given}". Use an ID from investigations list, such as inv_<uuid>.`,
  );
}

function parse(args: readonly string[]) {
  const { name, positionals } = workspaceArgs(args);
  const [, given, id, ...extra] = positionals;
  const action = chooseAction("investigations", given, ["list", "show", "delete"]);
  const command = `investigations ${action}`;
  if (action === "list") {
    noMore(command, positionals.slice(2));
    return { name, action } as const;
  }
  noMore(command, extra);
  return {
    name,
    action,
    id: investigationId(required(command, id, "an Investigation ID")),
  } as const;
}

const listing = (settings: CliSettings, workspace: string) =>
  text`  ${cliCommand(settings)} investigations list --workspace=${shellQuote(workspace)}`;

const missing = (settings: CliSettings, workspace: string) =>
  lines([
    text`Investigation not found in Workspace ${workspace}. Check its ID in the same Workspace.`,
    listing(settings, workspace),
  ]);

function request(settings: CliSettings, body: InvestigationsRequest, unavailable?: string) {
  return developerRequest(settings, investigationsPath, body, {
    unavailable,
    failure: InvestigationsFailure,
    explain: Match.valueTags({
      ...workspaceFailures(settings),
      InvestigationMissing: ({ workspace }: InvestigationMissing) => missing(settings, workspace),
      InvestigationUnderWay: () =>
        "This Investigation is still under way. Wait for it, or stop it in the browser.",
      UnreadableInvestigation: () =>
        "This version of Friction can't read this Investigation's Findings. Update Friction, or delete the Investigation.",
    }),
  });
}

const ended = {
  timedOut: "ran out of time",
  cancelled: "cancelled",
  failed: "failed",
  underWay: "under way",
  interrupted: "interrupted",
} as const satisfies Record<Exclude<Investigation["progress"], "finished">, string>;

function outcome({ progress, findings, comparison }: InvestigationSummary) {
  if (progress !== "finished") return ended[progress];
  if (!comparison) return counted(findings, "Finding");
  const { improvements, regressions, unchanged, unclear } = comparison;
  return inline([
    unchanged && text`no change`,
    unclear && text`can't tell`,
    improvements > 0 && text`${counted(improvements, "Improvement")}`,
    regressions > 0 && text`${counted(regressions, "Regression")}`,
  ]);
}

function describe(investigation: InvestigationSummary) {
  const { id, question, analyst, startedAt, sources, records, comparison } = investigation;
  const about = comparison ? `Change: ${comparison.change}` : question;
  return lines([
    text`Investigation ${id} · ${outcome(investigation)}`,
    indent(
      lines([
        about !== null && text`${about.trim().replaceAll(/\s+/g, " ")}`,
        inline([
          text`${analystProducts[analyst]}`,
          text`${counted(sources, "Source")}`,
          text`${counted(records, "Record")}`,
          text`${startedAt}`,
        ]),
      ]),
    ),
  ]);
}

function list({ workspace, investigations }: typeof Listed.Type) {
  if (!investigations.length) return text`No Investigations in Workspace ${workspace}.`;
  return sections([text`Workspace ${workspace}`, ...investigations.map(describe)]);
}

function summarized({ sources, findings, comparison, ...rest }: Investigation) {
  const result = comparison?.result;
  const effects = result ? [result.finding, ...result.others].map(({ effect }) => effect) : [];
  const counts = (wanted: string) => effects.filter((effect) => effect === wanted).length;
  return {
    ...rest,
    sources: sources.length,
    findings: findings.length,
    comparison: comparison && {
      change: comparison.change,
      improvements: counts("improvement"),
      regressions: counts("regression"),
      unchanged: counts("unchanged") > 0,
      unclear: counts("unclear") > 0,
    },
  };
}

const remove = Effect.fn(function* (
  settings: CliSettings,
  selection: InvestigationsRequest["selection"],
  id: InvestigationId,
  ask: Ask | undefined,
) {
  const listed = yield* request(settings, { action: "list", selection });
  const { workspace, investigations } = yield* readResponse(Listed, listed);
  const investigation = investigations.find((one) => one.id === id);
  if (!investigation) return yield* Effect.fail(missing(settings, workspace));
  if (!ask)
    return yield* Effect.fail("Deleting an Investigation requires an interactive terminal.");
  const answer = yield* ask(
    lines([
      sections([text`Workspace ${workspace}`, describe(investigation)]),
      text`Deleting this Investigation deletes its Findings too. The Sources it examined will stay.`,
      text`Type delete to delete ${id} from Workspace ${workspace} · [Enter] cancel\n`,
    ]),
  );
  if (answer.trim() !== "delete") return text`Cancelled. The Investigation was kept.`;
  const unavailable = lines([
    text`The Investigation may have been deleted. Check the Workspace before retrying.`,
    listing(settings, workspace),
  ]);
  const response = yield* request(settings, { action: "delete", selection, id }, unavailable);
  yield* Schema.decodeUnknownEffect(Deleted)(response).pipe(Effect.mapError(() => unavailable));
  return text`Deleted ${id} from Workspace ${workspace}.`;
});

export const investigationsCommand = Effect.fn(function* (
  settings: CliSettings,
  cwd: string,
  args: readonly string[],
  ask?: Ask,
) {
  const command = yield* readArguments(investigationsUsage, () => parse(args));
  const selection = yield* workspaceSelection(cwd, command.name);
  if (command.action === "list") {
    const result = yield* request(settings, { action: "list", selection });
    return list(yield* readResponse(Listed, result));
  }
  const { action, id } = command;
  if (action === "delete")
    return yield* remove(
      settings,
      selection,
      id,
      ask ?? (interactiveTerminal() ? terminal : undefined),
    );
  const result = yield* request(settings, { action, selection, id });
  const shown = yield* readResponse(Shown, result);
  return sections([describe(summarized(shown.investigation)), displayFindings(settings, shown)]);
});
