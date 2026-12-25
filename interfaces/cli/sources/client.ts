import { parseRecordRef } from "@friction/sources/core";
import { Effect, Match, Schema } from "effect";
import { developerRequest, readResponse } from "../developer-client.ts";
import { cliCommand, shellQuote, uncertainChange, type CliSettings } from "../commands.ts";
import { fields, indent, lines, type Output, sections, text } from "../output.ts";
import { displayRecords, recordScreens } from "../record-display.ts";
import {
  sourcesPath,
  Catalog,
  Details,
  SourceId,
  SourcePage,
  SourceFailure,
  type SourceMissing,
  type SourcesRequest,
} from "./contract.ts";
import { sessionLabels } from "../session-labels.ts";
import { interactiveTerminal, terminal, type Ask } from "../terminal.ts";
import { workspaceArgs, workspaceSelection, workspaceFailures } from "../workspaces/client.ts";

export function requestSources(settings: CliSettings, body: SourcesRequest, unavailable?: string) {
  return developerRequest(settings, sourcesPath, body, {
    unavailable,
    failure: SourceFailure,
    explain: Match.valueTags({
      ...workspaceFailures(settings),
      SourceMissing: ({ workspace }: SourceMissing) =>
        lines([
          text`Source not found in Workspace ${workspace}. Check the Source ID in the same Workspace.`,
          text`  ${cliCommand(settings)} sources list --workspace=${shellQuote(workspace)}`,
        ]),
      StaleRemoval: () => "The Workspace or Source changed. Review it again before removing it.",
      UnreadableRecord: () =>
        "This version of Friction can't read a saved Record in this Source. Update Friction, or remove the Source and import the session again.",
    }),
  });
}

function parse(args: readonly string[]) {
  const { name, positionals } = workspaceArgs(args);
  const [command, action, id] = positionals;
  if (command !== "sources") throw new Error();
  if (action === "list" && positionals.length === 2) return { name, action } as const;
  if (!id || positionals.length !== 3) throw new Error();
  if (action === "show") {
    const target = parseRecordRef(id) ?? {
      id: Schema.decodeUnknownSync(SourceId)(id),
      position: undefined,
    };
    return { name, action, ...target } as const;
  }
  if (action === "remove")
    return { name, action, id: Schema.decodeUnknownSync(SourceId)(id) } as const;
  throw new Error();
}

function describe(source: (typeof Details.Type)["source"]) {
  const { id, type, externalId, recordCount, startedAt, endedAt, servers } = source;
  const times = [...new Set([startedAt, endedAt])].filter((time) => time !== null);
  return lines([
    text`Source ${id} · ${recordCount} ${recordCount === 1 ? "Record" : "Records"}`,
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
type ReadPage = (range: Range) => ReturnType<typeof readPage>;

const readPage = Effect.fn(function* (
  settings: CliSettings,
  target: { selection: SourcesRequest["selection"]; id: string },
  range: Range,
) {
  const data = yield* requestSources(settings, { action: "show", ...target, ...range });
  const page = yield* readResponse(SourcePage, data);
  return page.map(({ record, ...metadata }) => ({ ...record, ...metadata }));
});

const printRecords = Effect.fn(function* (
  read: ReadPage,
  details: typeof Details.Type,
  { position: first, through }: Range,
) {
  const output = [heading(details)];
  let position = first;
  while (position <= through) {
    const records = yield* read({ position, through });
    output.push(displayRecords(position, records));
    position += records.length;
  }
  return sections(output);
});

const browseRecords = Effect.fn(function* (
  read: ReadPage,
  details: typeof Details.Type,
  { position: first, through }: Range,
  ask: Ask,
) {
  let introduction: Output | undefined = heading(details);
  let position = first;
  while (true) {
    const records = yield* read({ position, through });
    const screens = recordScreens(position, records);
    position += records.length;

    for (const [index, { text: shown }] of screens.entries()) {
      const screen = sections([introduction, shown]);
      introduction = undefined;
      const lastScreen = position > through && index === screens.length - 1;
      if (lastScreen) return screen;

      const answer = yield* ask(sections([screen, text`[n]ext · [Enter] close\n`]));
      if (!wantsNext(answer)) return text`Closed Source ${details.source.id}.`;
    }
  }
});

function wantsNext(answer: string) {
  return ["n", "next"].includes(answer.trim().toLowerCase());
}

const remove = Effect.fn(function* (
  settings: CliSettings,
  selection: SourcesRequest["selection"],
  details: typeof Details.Type,
  ask: Ask | undefined,
) {
  if (!ask) return yield* Effect.fail("Removing a Source requires an interactive terminal.");
  const { id, recordCount } = details.source;
  const answer = yield* ask(
    lines([
      heading(details),
      text`Removing this Source deletes its Records and invalidates their citations.`,
      text`The original transcript and copies in other Workspaces will stay intact.`,
      text`Type remove to delete ${id} from Workspace ${details.workspace} · [Enter] cancel\n`,
    ]),
  );
  if (answer.trim() !== "remove") return text`Cancelled. The Source was kept.`;
  const unavailable = uncertainChange(settings, details.workspace);
  const response = yield* requestSources(
    settings,
    {
      action: "remove",
      selection,
      id,
      recordCount,
    },
    unavailable,
  );
  yield* Schema.decodeUnknownEffect(Schema.Struct({ removed: Schema.Literal(id) }))(response).pipe(
    Effect.mapError(() => unavailable),
  );
  return text`Removed ${id} and ${recordCount} Records from Workspace ${details.workspace}.`;
});

export const sourcesCommand = Effect.fn(function* (
  settings: CliSettings,
  cwd: string,
  args: readonly string[],
  usage: string,
  ask?: Ask,
) {
  const command = yield* Effect.try({ try: () => parse(args), catch: () => usage });
  const selection = yield* workspaceSelection(cwd, command.name);
  if (command.action === "list") {
    const result = yield* requestSources(settings, { action: "list", selection });
    return list(yield* readResponse(Catalog, result));
  }
  const result = yield* requestSources(settings, {
    action: "describe",
    selection,
    id: command.id,
  });
  const details = yield* readResponse(Details, result);
  const prompt = ask ?? (interactiveTerminal() ? terminal : undefined);
  if (command.action === "remove") return yield* remove(settings, selection, details, prompt);
  const { position } = command;
  if (position !== undefined && position > details.source.recordCount)
    return yield* Effect.fail(lines([text`Record R${position} not found.`, heading(details)]));

  const range =
    position === undefined
      ? { position: 1, through: details.source.recordCount }
      : { position, through: position };
  const read: ReadPage = (next) => readPage(settings, { selection, id: command.id }, next);
  if (!prompt) return yield* printRecords(read, details, range);
  return yield* browseRecords(read, details, range, prompt);
});
