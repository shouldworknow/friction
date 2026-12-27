import { parseRecordRef } from "@friction/sources/core";
import { Effect, Match, Schema } from "effect";
import { developerRequest, readResponse } from "../developer-client.ts";
import { cliCommand, shellQuote, uncertainChange, type CliSettings } from "../commands.ts";
import { counted, fields, grouped, indent, lines, sections, text } from "../output.ts";
import { showPages, type Page } from "../pages.ts";
import { displayRecords } from "../record-display.ts";
import {
  sourcesPath,
  Catalog,
  Details,
  Removal,
  Removed,
  SourceId,
  SourcePage,
  SourceFailure,
  type SourceMissing,
  type SourcesRequest,
} from "./contract.ts";
import { sessionLabels } from "../session-labels.ts";
import { interactiveTerminal, terminal, type Ask } from "../terminal.ts";
import { chooseAction, noMore, readArguments, required, UsageError, type Usage } from "../usage.ts";
import { workspaceArgs, workspaceSelection, workspaceFailures } from "../workspaces/client.ts";

/** Explains the failures of a request that names a Workspace and may name a Source. */
export function sourceFailures(settings: CliSettings) {
  return {
    ...workspaceFailures(settings),
    SourceMissing: ({ workspace }: SourceMissing) =>
      lines([
        text`Source not found in Workspace ${workspace}. Check the Source ID in the same Workspace.`,
        text`  ${cliCommand(settings)} sources list --workspace=${shellQuote(workspace)}`,
      ]),
  };
}

export function requestSources(settings: CliSettings, body: SourcesRequest, unavailable?: string) {
  return developerRequest(settings, sourcesPath, body, {
    unavailable,
    failure: SourceFailure,
    explain: Match.valueTags({
      ...sourceFailures(settings),
      StaleRemoval: () => "The Workspace or Source changed. Review it again before removing it.",
      UnreadableRecord: () =>
        "This version of Friction can't read a saved Record in this Source. Update Friction, or remove the Source and import the session again.",
    }),
  });
}

export const sourcesUsage: Usage = [
  ["sources list [--workspace <name>]", "List imported Sources"],
  [
    "sources show <source-id|record-ref> [R<position>...] [--workspace <name>]",
    "Inspect a Source or cited Records",
  ],
  ["sources remove <source-id> [--workspace <name>]", "Remove a Source and its Records"],
];

const whereToFindIds = "Use an ID from sources list, such as src_<uuid>";

export function sourceId(given: string) {
  if (Schema.is(SourceId)(given)) return given;
  throw new UsageError(`Invalid Source ID "${given}". ${whereToFindIds}.`);
}

function sourceOrRecord(given: string) {
  const record = parseRecordRef(given);
  if (record) return record;
  if (Schema.is(SourceId)(given)) return { id: given, position: undefined };
  throw new UsageError(
    `Invalid Source ID or Record ref "${given}". ${whereToFindIds}, or add .R<position> for one Record.`,
  );
}

// analyze cites the Records of one Source on a line: a whole ref, then the other positions.
function samePosition(given: string) {
  const position = Number(/^R([1-9]\d*)$/.exec(given)?.[1]);
  if (Number.isSafeInteger(position)) return position;
  throw new UsageError(
    `Invalid position "${given}". After a Record ref, add R<position> for another Record of the same Source.`,
  );
}

function sourceOrRecords(command: string, given: string, more: readonly string[]) {
  const { id, position } = sourceOrRecord(given);
  if (position !== undefined)
    return { id, positions: [...new Set([position, ...more.map(samePosition)])] };
  if (more[0] !== undefined)
    throw new UsageError(
      `Unexpected argument "${more[0]}" for ${command}. Name the first Record whole, as <source-id>.R<position>.`,
    );
  return { id, positions: undefined };
}

function parse(args: readonly string[]) {
  const { name, positionals } = workspaceArgs(args);
  const [, given, id, ...extra] = positionals;
  const action = chooseAction("sources", given, ["list", "show", "remove"]);
  const command = `sources ${action}`;
  if (action === "list") {
    noMore(command, positionals.slice(2));
    return { name, action } as const;
  }
  if (action === "show") {
    const first = required(command, id, "a Source ID or Record ref");
    return { name, action, ...sourceOrRecords(command, first, extra) } as const;
  }
  noMore(command, extra);
  return { name, action, id: sourceId(required(command, id, "a Source ID")) } as const;
}

function describe(source: (typeof Details.Type)["source"]) {
  const { id, type, externalId, recordCount, characters, startedAt, endedAt, servers } = source;
  const times = [...new Set([startedAt, endedAt])].filter((time) => time !== null);
  return lines([
    text`Source ${id} · ${recordCount} ${recordCount === 1 ? "Record" : "Records"} · ${grouped(characters)} characters`,
    indent(
      lines([
        fields({ [sessionLabels[type]]: externalId }),
        times.length > 0 && text`${times.join(" – ")}`,
        servers.length > 0 && fields({ "MCP servers": servers.join(", ") }),
      ]),
    ),
  ]);
}

function list({ workspace, sources }: typeof Catalog.Type) {
  if (!sources.length) return text`No Sources in Workspace ${workspace}.`;
  return sections([text`Workspace ${workspace}`, ...sources.map(describe)]);
}

function heading({ workspace, source }: typeof Details.Type) {
  return sections([text`Workspace ${workspace}`, describe(source)]);
}

type Range = { position: number; through: number };
type ReadRange = (range: Range) => ReturnType<typeof readRange>;

const readRange = Effect.fn(function* (
  settings: CliSettings,
  target: { selection: SourcesRequest["selection"]; id: string },
  range: Range,
) {
  const data = yield* requestSources(settings, { action: "show", ...target, ...range });
  const page = yield* readResponse(SourcePage, data);
  return page.map(({ record, ...metadata }) => ({ ...record, ...metadata }));
});

function pageFrom(read: ReadRange, { position, through }: Range): Effect.Effect<Page, string> {
  return Effect.map(read({ position, through }), (records) => {
    const following = position + records.length;
    return {
      blocks: displayRecords(position, records),
      next: following > through ? undefined : pageFrom(read, { position: following, through }),
    };
  });
}

const mostNamed = 10;
const longestTitle = 100;

function titled(title: string) {
  const line = title.replaceAll(/\s+/g, " ");
  const characters = Array.from(new Intl.Segmenter().segment(line), ({ segment }) => segment);
  if (characters.length <= longestTitle) return line;
  return `${characters.slice(0, longestTitle).join("").trimEnd()}…`;
}

/** Names the Findings that nobody could check any more, and offers to delete them too. */
function affected(investigations: (typeof Removal.Type)["investigations"]) {
  const citing = investigations.flatMap(({ id, citing: titles }) =>
    titles.map((title) => text`  ${titled(title)} · ${id}`),
  );
  const unnamed = citing.length - mostNamed;
  const held = investigations.reduce((sum, { findings }) => sum + findings, 0);
  const others = held - citing.length;
  return lines([
    text`\n${counted(citing.length, "saved Finding")} would stay, but nobody could check what ${citing.length === 1 ? "it says" : "they say"} about this Source:`,
    ...citing.slice(0, mostNamed),
    unnamed > 0 && text`  and ${unnamed} more`,
    text`Type remove all to also delete ${counted(investigations.length, "Investigation")} with ${counted(held, "Finding")}${others > 0 ? `, ${others} of which ${others === 1 ? "doesn't" : "don't"} cite it` : ""}.\n`,
  ]);
}

const removalQuestion = (removal: typeof Removal.Type) =>
  lines([
    heading(removal),
    text`Removing this Source deletes its Records and invalidates their citations.`,
    text`The original transcript and copies in other Workspaces will stay intact.`,
    removal.investigations.length > 0 && affected(removal.investigations),
    removal.isUnderWay &&
      text`An Investigation is under way. If it examines this Source, what it finds would stay.\n`,
    text`Type remove to delete ${removal.source.id} from Workspace ${removal.workspace} · [Enter] cancel\n`,
  ]);

/** Says what still cites a removed Source, beyond what a person chose to keep. */
function stayed(
  settings: CliSettings,
  workspace: string,
  { remaining }: typeof Removed.Type,
  expected: readonly string[],
) {
  if (!remaining)
    return lines([
      text`Friction couldn't check whether Findings still cite it. To look for them, run`,
      text`  ${cliCommand(settings)} investigations list --workspace=${shellQuote(workspace)}`,
    ]);
  const [first, ...others] = remaining.filter(({ id }) => !expected.includes(id));
  if (!first) return undefined;
  const count = 1 + others.length;
  return lines([
    text`${counted(count, "Investigation")} with Findings about it ${count === 1 ? "wasn't" : "weren't"} deleted. To delete one, run`,
    ...[first, ...others.slice(0, mostNamed - 1)].map(
      ({ id }) =>
        text`  ${cliCommand(settings)} investigations delete ${id} --workspace=${shellQuote(workspace)}`,
    ),
    count > mostNamed && text`  and ${count - mostNamed} more`,
  ]);
}

const remove = Effect.fn(function* (
  settings: CliSettings,
  selection: SourcesRequest["selection"],
  removal: typeof Removal.Type,
  ask: Ask | undefined,
) {
  if (!ask) return yield* Effect.fail("Removing a Source requires an interactive terminal.");
  const { workspace, investigations } = removal;
  const named = investigations.map((one) => one.id);
  const { id, recordCount } = removal.source;
  const answer = yield* ask(removalQuestion(removal));
  const withInvestigations = answer.trim() === "remove all" && investigations.length > 0;
  if (answer.trim() !== "remove" && !withInvestigations)
    return text`Cancelled. The Source was kept.`;
  const unavailable = lines([
    uncertainChange(settings, workspace),
    withInvestigations &&
      text`  ${cliCommand(settings)} investigations list --workspace=${shellQuote(workspace)}`,
  ]);
  const response = yield* requestSources(
    settings,
    {
      action: "remove",
      selection,
      id,
      recordCount,
      investigations: withInvestigations ? named : [],
    },
    unavailable,
  );
  const outcome = yield* Schema.decodeUnknownEffect(Removed)(response).pipe(
    Effect.mapError(() => unavailable),
  );
  const { deleted } = outcome;
  const also = deleted > 0 ? `, and deleted ${counted(deleted, "Investigation")}` : "";
  return lines([
    text`Removed ${id} and ${recordCount} Records from Workspace ${workspace}${also}.`,
    stayed(settings, workspace, outcome, withInvestigations ? [] : named),
  ]);
});

const show = Effect.fn(function* (
  settings: CliSettings,
  target: Parameters<typeof readRange>[1],
  cited: readonly number[] | undefined,
  details: typeof Details.Type,
  prompt: Ask | undefined,
) {
  const { recordCount } = details.source;
  const absent = cited?.find((position) => position > recordCount);
  if (absent !== undefined)
    return yield* Effect.fail(lines([text`Record R${absent} not found.`, heading(details)]));

  const readUncited: ReadRange = (next) => readRange(settings, target, next);
  // Cited Records can lie anywhere in the Source. Read as a page, they share screens like the rest.
  const readCited = (positions: readonly number[]): ReadRange =>
    Effect.fn(function* ({ position: first }) {
      const page = positions.slice(first - 1, first - 1 + 10);
      const records = yield* Effect.forEach(page, (position) =>
        readUncited({ position, through: position }),
      );
      return records.flat();
    });
  const read = cited ? readCited(cited) : readUncited;
  const range = { position: 1, through: cited?.length ?? recordCount };
  const result = {
    heading: heading(details),
    first: yield* pageFrom(read, range),
    closed: () => text`Closed Source ${details.source.id}.`,
  };
  return yield* showPages(result, prompt);
});

export const sourcesCommand = Effect.fn(function* (
  settings: CliSettings,
  cwd: string,
  args: readonly string[],
  ask?: Ask,
) {
  const command = yield* readArguments(sourcesUsage, () => parse(args));
  const selection = yield* workspaceSelection(cwd, command.name);
  if (command.action === "list") {
    const result = yield* requestSources(settings, { action: "list", selection });
    return list(yield* readResponse(Catalog, result));
  }
  const target = { selection, id: command.id };
  const prompt = ask ?? (interactiveTerminal() ? terminal : undefined);
  if (command.action === "remove") {
    const reviewed = yield* requestSources(settings, { action: "reviewRemoval", ...target });
    return yield* remove(settings, selection, yield* readResponse(Removal, reviewed), prompt);
  }
  const result = yield* requestSources(settings, { action: "describe", ...target });
  const details = yield* readResponse(Details, result);
  return yield* show(settings, target, command.positions, details, prompt);
});
