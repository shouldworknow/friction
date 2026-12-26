import { longestSearch, parseRecordRef } from "@friction/sources/core";
import { Effect, Match } from "effect";
import { cliCommand, parseOptions, shellQuote, type CliSettings } from "../commands.ts";
import { developerRequest, readResponse } from "../developer-client.ts";
import { inline, lines, text } from "../output.ts";
import { showPages, type Page as Shown } from "../pages.ts";
import { message } from "../record-display.ts";
import { sourceFailures, sourceId } from "../sources/client.ts";
import { interactiveTerminal, terminal, type Ask } from "../terminal.ts";
import { noMore, readArguments, UsageError, type Usage } from "../usage.ts";
import { workspaceSelection } from "../workspaces/client.ts";
import { Found, RecordsFailure, recordsPath, type RecordsRequest } from "./contract.ts";

export const recordsUsage: Usage = [
  ["records [options] [--workspace <name>]", "Find Records across Sources"],
  ["  --source <source-id>", "Only in this Source"],
  ["  --tool <name>", "Only calls to this tool"],
  ["  --failed", "Only calls that failed"],
  ["  --search <text>", "Only Records that contain this text"],
];

function parse(args: readonly string[]) {
  const { positionals, values } = parseOptions(args, {
    workspace: { type: "string" },
    source: { type: "string" },
    tool: { type: "string" },
    search: { type: "string" },
    failed: { type: "boolean", default: false },
  });
  noMore("records", positionals.slice(1), true);
  const { source, search, failed } = values;
  const tool = values.tool?.trim();
  if (tool === "") throw new UsageError("Missing value for --tool.");
  if (search !== undefined && search.length > longestSearch)
    throw new UsageError(`Search for at most ${longestSearch} characters.`);

  return {
    name: values.workspace,
    criteria: {
      ...(source !== undefined && { sourceId: sourceId(source) }),
      ...(tool !== undefined && { tool }),
      ...(search !== undefined && { search }),
      ...(failed && { status: "failed" as const }),
    },
  };
}

type Page = typeof Found.Type;
type Entry = Exclude<Page["records"][number], { unavailable: true }>;

const payload = (content: string) => lines(content.split("\n").map((line) => text`  ${line}`));

const outcome = ({ status }: Entry) => (status === undefined ? "" : ` (${status})`);

function action(entry: Entry) {
  const { server, tool } = entry;
  const call = server === undefined || tool === undefined ? "" : `  ${server} / ${tool}`;
  return text`  Action${call}${outcome(entry)}`;
}

function feedback(entry: Entry) {
  const answered = parseRecordRef(entry.counterpartRef ?? "")?.position;
  return text`  Feedback${answered === undefined ? "" : ` for R${answered}`}${outcome(entry)}`;
}

function body(entry: Entry) {
  const { content, phase } = entry;
  return Match.value(entry.kind).pipe(
    Match.when("request", () => message("User", content)),
    Match.when("agent", () => message(phase ? `Agent (${phase})` : "Agent", content)),
    Match.when("action", () => lines([action(entry), payload(content)])),
    Match.when("feedback", () => lines([feedback(entry), payload(content)])),
    Match.when("omission", () => text`  Omitted interrupted turn`),
    Match.exhaustive,
  );
}

// A short Record already shows the text that matched.
function matches({ content, hits = [], moreHits }: Entry) {
  const elsewhere = hits.filter(({ field, excerpt }) => field === "content" && excerpt !== content);
  return [
    ...elsewhere.map(({ excerpt }) => message("Match", excerpt)),
    moreHits && text`  More matches in this Record`,
  ];
}

function display(entry: Page["records"][number]) {
  if ("unavailable" in entry) return text`${entry.ref} · unavailable`;
  const { ref, turn, timestamp, shortened, truncated, redactionCategories = [] } = entry;
  return lines([
    inline([
      text`${ref}`,
      text`Turn ${turn}`,
      timestamp !== undefined && text`${timestamp}`,
      shortened && text`shortened`,
      truncated && text`TRUNCATED`,
    ]),
    body(entry),
    ...redactionCategories.map((category) => text`  Redaction (${category})`),
    ...matches(entry),
  ]);
}

function heading({ workspace, total }: Page) {
  return text`Workspace ${workspace} · ${total} ${total === 1 ? "Record" : "Records"}`;
}

const isShortened = (entry: Page["records"][number]) => "shortened" in entry;

function howToOpen(settings: CliSettings, { workspace }: Page) {
  return lines([
    text`Open a shortened Record in full with`,
    text`  ${cliCommand(settings)} sources show <record-ref> --workspace=${shellQuote(workspace)}`,
  ]);
}

type Read = (offset: number) => Effect.Effect<Page, string>;

// Each page is a slice of a fresh search, so a Source that arrives or leaves would shift the rest.
const following = Effect.fn(function* (read: Read, first: Page, offset: number) {
  const page = yield* read(offset);
  if (page.total === first.total) return page;
  return yield* Effect.fail(
    text`The Records in Workspace ${first.workspace} changed while you were reading them. Run the command again.`,
  );
});

// The project can be linked to another Workspace while someone reads, so advice names the first one.
function pagesFrom(settings: CliSettings, read: Read, first: Page) {
  const pageOf = ({ records, nextOffset }: Page, shortenedBefore: boolean): Shown => {
    const shortened = shortenedBefore || records.some(isShortened);
    return {
      blocks: records.map(display),
      next:
        nextOffset === null
          ? undefined
          : Effect.map(following(read, first, nextOffset), (page) => pageOf(page, shortened)),
      advice: shortened ? howToOpen(settings, first) : undefined,
    };
  };
  return pageOf(first, false);
}

export const recordsCommand = Effect.fn(function* (
  settings: CliSettings,
  cwd: string,
  args: readonly string[],
  ask?: Ask,
) {
  const { name, criteria } = yield* readArguments(recordsUsage, () => parse(args));
  const selection = yield* workspaceSelection(cwd, name);
  const read: Read = Effect.fn(function* (offset) {
    const request: RecordsRequest = { action: "find", selection, ...criteria, offset };
    const response = yield* developerRequest(settings, recordsPath, request, {
      failure: RecordsFailure,
      explain: Match.valueTags({
        ...sourceFailures(settings),
        UnreadableRecord: () =>
          "This version of Friction can't read one of the saved Records. Update Friction, or add --source to find its Source, then remove that Source and import the session again.",
      }),
    });
    return yield* readResponse(Found, response);
  });

  const first = yield* read(0);
  if (first.total === 0) return text`No Records match in Workspace ${first.workspace}.`;
  const result = {
    heading: heading(first),
    first: pagesFrom(settings, read, first),
    closed: (shown: number) => text`Closed after ${shown} of ${first.total} Records.`,
  };
  return yield* showPages(result, ask ?? (interactiveTerminal() ? terminal : undefined));
});
