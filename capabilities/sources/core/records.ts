import * as Result from "effect/Result";
import { SourcesUnavailable, UnreadableRecord } from "./errors.ts";
import type { Criteria, Range, Surroundings } from "./read-request.ts";
import {
  type CallStatus,
  type Citation,
  type RedactedRecord,
  recordRef,
  type SourceId,
} from "./source.ts";

type Identity = {
  readonly sourceId: SourceId;
  readonly position: number;
  readonly turn: number;
  readonly kind: RedactedRecord["kind"];
};
type Header = Identity & {
  readonly server: string | null;
  readonly tool: string | null;
  readonly status: typeof CallStatus.Type | null;
  readonly actionPosition: number | null;
};
/** What an Action and its Feedback have in common, and how each finds the other. */
type Call = {
  readonly server: string;
  readonly tool: string;
  readonly status: typeof CallStatus.Type;
  readonly counterpartRef: string;
};
export type Located = Identity & { readonly ref: string } & Partial<Call>;

// Exact reads can skip unrelated positions between an Action and its Feedback.
function locate(rows: readonly Header[]) {
  const located: Located[] = [];
  const actions = new Map<number, { item: Located; server: string; tool: string }>();
  for (const { sourceId, position, kind, turn, actionPosition, status, server, tool } of rows) {
    const item: Located = { sourceId, position, kind, turn, ref: recordRef(sourceId, position) };
    if (server && tool) actions.set(position, { item, server, tool });
    if (actionPosition && status) {
      const action = actions.get(actionPosition);
      if (!action) return Result.fail(new UnreadableRecord());
      const call = { server: action.server, tool: action.tool, status };
      Object.assign(action.item, { ...call, counterpartRef: item.ref } satisfies Call);
      Object.assign(item, { ...call, counterpartRef: action.item.ref } satisfies Call);
      actions.delete(actionPosition);
    }
    located.push(item);
  }
  return Result.succeed(located);
}

/** Pairs each Action with its Feedback, keeping the order in which Sources were requested. */
export function indexRecords(
  rows: readonly Header[],
  sourceIds?: readonly SourceId[],
): Result.Result<Located[], SourcesUnavailable | UnreadableRecord> {
  const sources = Map.groupBy(rows, (row) => row.sourceId);
  const ids = sourceIds ? new Set(sourceIds) : sources.keys();
  const result: Located[] = [];
  for (const id of ids) {
    const group = sources.get(id);
    if (!group) return Result.fail(new SourcesUnavailable());
    const items = locate(group);
    if (Result.isFailure(items)) return items;
    for (const item of items.success) result.push(item);
  }
  return Result.succeed(result);
}

function within(n: number, bounds: Range | undefined) {
  return !bounds || (bounds.from <= n && n <= bounds.to);
}

export function matches(item: Located, criteria: Criteria) {
  for (const field of ["server", "tool", "status"] as const) {
    if (criteria[field] && item[field] !== criteria[field]) return false;
  }
  if (criteria.kinds && !criteria.kinds.includes(item.kind)) return false;
  return within(item.turn, criteria.turns) && within(item.position, criteria.positions);
}

/** The names that were recorded, for a server or tool filter that names none of them. */
type KnownNames = {
  readonly knownServers?: readonly string[];
  readonly knownTools?: readonly string[];
};

const inCodeOrder = (a: string, b: string) => (a < b ? -1 : Number(a > b));

// A filter that finds nothing reads as "no such calls". Show a likely misspelling for what it is.
export function knownNames(items: readonly Located[], criteria: Criteria): KnownNames {
  const calls = items.flatMap(({ server, tool }) => (server && tool ? [{ server, tool }] : []));

  const servers = new Set(calls.map((call) => call.server));
  if (criteria.server && !servers.has(criteria.server))
    return { knownServers: [...servers].toSorted(inCodeOrder) };

  const onServer = calls.filter((call) => !criteria.server || call.server === criteria.server);
  const tools = new Set(onServer.map((call) => call.tool));
  if (criteria.tool && !tools.has(criteria.tool))
    return { knownTools: [...tools].toSorted(inCodeOrder) };
  return {};
}

export type Found = {
  readonly type: "found";
  readonly item: Located;
  readonly matched: boolean;
};
type Unavailable = { readonly type: "unavailable"; readonly ref: string };
export type Selection = KnownNames & {
  readonly selected: readonly (Found | Unavailable)[];
  readonly matchCount: number;
};

function groupKey(item: Located, surroundings: Surroundings) {
  if (surroundings === "turn") return `${item.sourceId}.T${item.turn}`;
  if (surroundings === "interaction" && item.kind === "feedback" && item.counterpartRef)
    return item.counterpartRef;
  return item.ref;
}

export function withSurroundings(
  items: readonly Located[],
  matching: readonly Located[],
  surroundings: Surroundings,
): Selection {
  const matched = new Set(matching);
  const groups = new Set(matching.map((item) => groupKey(item, surroundings)));

  const selected = items
    .filter((item) => groups.has(groupKey(item, surroundings)))
    .map((item) => ({ type: "found" as const, item, matched: matched.has(item) }));
  return { selected, matchCount: matching.length };
}

export function inCitedOrder(
  items: readonly Located[],
  citations: readonly Citation[],
  surroundings: Surroundings,
): Selection {
  const cited = new Set(citations.map(({ id, position }) => recordRef(id, position)));
  const available = new Map(items.map((item) => [item.ref, item]));
  const groups = Map.groupBy(items, (item) => groupKey(item, surroundings));

  const keys = new Set<string>();
  for (const ref of cited) {
    const item = available.get(ref);
    keys.add(item ? groupKey(item, surroundings) : ref);
  }

  const selected = [...keys].flatMap((key): Selection["selected"] => {
    const group = groups.get(key);
    if (!group) return [{ type: "unavailable", ref: key }];
    return group.map((item) => ({ type: "found", item, matched: cited.has(item.ref) }));
  });
  return { selected, matchCount: [...cited].filter((ref) => available.has(ref)).length };
}
