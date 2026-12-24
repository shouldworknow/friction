import { parseRecordRef } from "@friction/sources/core";
import { Effect, Schema } from "effect";
import { developerRequest } from "../developer-client.ts";
import { cliCommand, shellQuote, uncertainChange, type CliSettings } from "../commands.ts";
import { displayRecords, recordScreens, visible } from "../record-display.ts";
import {
  sourcesPath,
  Catalog,
  Details,
  SourceId,
  SourcePage,
  SourceFailure,
  type SourcesRequest,
} from "./contract.ts";
import { interactiveTerminal, terminal, type Ask } from "../terminal.ts";
import { workspaceArgs, workspaceSelection, workspaceRecovery } from "../workspaces/client.ts";

export function requestSources(settings: CliSettings, body: object, unavailable?: string) {
  return developerRequest(settings, sourcesPath, body, SourceFailure, { unavailable }).pipe(
    Effect.mapError((error) => {
      if (typeof error === "string" || error.kind !== "SourceMissing")
        return workspaceRecovery(error, settings);
      const { workspace } = error;
      return `Source not found in Workspace ${workspace}. Check the Source ID in the same Workspace.\n  ${cliCommand(settings)} sources list --workspace=${shellQuote(workspace)}`;
    }),
  );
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
  const { id, externalId, recordCount, startedAt, endedAt, servers } = source;
  const time = [...new Set([startedAt, endedAt])].flatMap((stamp) =>
    stamp ? [visible(stamp)] : [],
  );
  return [
    `Source ${id} · ${recordCount} ${recordCount === 1 ? "Record" : "Records"}`,
    "  Codex session " + externalId,
    time.length ? "  " + time.join(" – ") : undefined,
    servers.length ? "  MCP servers  " + servers.map(visible).join(", ") : undefined,
  ]
    .filter(Boolean)
    .join("\n");
}

function list({ workspace, sources }: typeof Catalog.Type) {
  if (!sources.length) return "No Sources in Workspace " + workspace + ".";
  return ["Workspace " + workspace, ...sources.map(describe)].join("\n\n");
}

function heading({ workspace, source }: typeof Details.Type) {
  return "Workspace " + workspace + "\n\n" + describe(source);
}

const show = Effect.fn(function* (
  settings: CliSettings,
  selection: SourcesRequest["selection"],
  details: typeof Details.Type,
  ask: Ask | undefined,
  citation: number | undefined,
) {
  const { id, recordCount } = details.source;
  const through = citation ?? recordCount;
  const output = [heading(details)];
  let position = citation ?? 1;
  while (position <= through) {
    const data = yield* requestSources(settings, {
      action: "show",
      selection,
      id,
      position,
      through,
    });
    const page = yield* Schema.decodeUnknownEffect(SourcePage)(data);
    const records = page.map(({ record, ...metadata }) => ({ ...record, ...metadata }));
    if (!ask) {
      output.push(displayRecords(position, records));
      position += page.length;
      continue;
    }
    const screens = recordScreens(position, records);
    position += page.length;
    for (const [index, screen] of screens.entries()) {
      output.push(screen.text);
      if (position > through && index === screens.length - 1) continue;
      const answer = yield* ask(output.join("\n\n") + "\n\n[n]ext · [Enter] close\n");
      if (!["n", "next"].includes(answer.trim().toLowerCase())) return "Closed Source " + id + ".";
      output.length = 0;
    }
  }
  return output.join("\n\n");
});

const remove = Effect.fn(function* (
  settings: CliSettings,
  selection: SourcesRequest["selection"],
  details: typeof Details.Type,
  ask: Ask | undefined,
) {
  if (!ask) return yield* Effect.fail("Removing a Source requires an interactive terminal.");
  const { id, recordCount } = details.source;
  const answer = yield* ask(
    [
      heading(details),
      "Removing this Source deletes its Records and invalidates their citations.",
      "The original transcript and copies in other Workspaces will stay intact.",
      `Type remove to delete ${id} from Workspace ${details.workspace} · [Enter] cancel\n`,
    ].join("\n"),
  );
  if (answer.trim() !== "remove") return "Cancelled. The Source was kept.";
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
  return `Removed ${id} and ${recordCount} Records from Workspace ${details.workspace}.`;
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
    return list(yield* Schema.decodeUnknownEffect(Catalog)(result));
  }
  const result = yield* requestSources(settings, {
    action: "describe",
    selection,
    id: command.id,
  });
  const details = yield* Schema.decodeUnknownEffect(Details)(result);
  const prompt = ask ?? (interactiveTerminal() ? terminal : undefined);
  if (command.action === "remove") return yield* remove(settings, selection, details, prompt);
  const { position } = command;
  if (position !== undefined && position > details.source.recordCount)
    return yield* Effect.fail(`Record R${position} not found.\n${heading(details)}`);
  return yield* show(settings, selection, details, prompt, position);
});
