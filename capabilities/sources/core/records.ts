import type { Context, Criteria, Range } from "./read-request.ts";
import {
  type CallStatus,
  type Citation,
  type RedactedRecord,
  recordRef,
  type SourceId,
} from "./source.ts";

type Identity = {
  sourceId: SourceId;
  position: number;
  turn: number;
  kind: RedactedRecord["kind"];
};
type Header = Identity & {
  server: string | null;
  tool: string | null;
  status: typeof CallStatus.Type | null;
  actionPosition: number | null;
};
type Interaction = {
  server: string;
  tool: string;
  status: typeof CallStatus.Type;
  counterpartRef: string;
};
export type Located = Identity & { ref: string; interaction?: Interaction };

// Exact reads can skip unrelated positions between an Action and its Feedback.
function locate(rows: Header[]) {
  const located: Located[] = [];
  const actions = new Map<number, { item: Located; server: string; tool: string }>();
  for (const { sourceId, position, kind, turn, actionPosition, status, server, tool } of rows) {
    const item: Located = { sourceId, position, kind, turn, ref: recordRef(sourceId, position) };
    if (server && tool) actions.set(position, { item, server, tool });
    if (actionPosition && status) {
      const action = actions.get(actionPosition);
      if (!action) return undefined;
      const pair = { server: action.server, tool: action.tool, status };
      action.item.interaction = { ...pair, counterpartRef: item.ref };
      item.interaction = { ...pair, counterpartRef: action.item.ref };
      actions.delete(actionPosition);
    }
    located.push(item);
  }
  return located;
}

export function indexRecords(rows: readonly Header[], sourceIds?: readonly SourceId[]) {
  const sources = Map.groupBy(rows, (row) => row.sourceId);
  const ids = sourceIds ? new Set(sourceIds) : sources.keys();
  const result: Located[] = [];
  for (const id of ids) {
    const group = sources.get(id);
    if (!group) return undefined;
    const items = locate(group);
    if (!items) return undefined;
    for (const item of items) result.push(item);
  }
  return result;
}

function within(n: number, bounds: Range | undefined) {
  return !bounds || (bounds.from <= n && n <= bounds.to);
}

export function matches(item: Located, criteria: Criteria) {
  for (const field of ["server", "tool", "status"] as const) {
    if (criteria[field] && item.interaction?.[field] !== criteria[field]) return false;
  }
  if (criteria.kinds && !criteria.kinds.includes(item.kind)) return false;
  return within(item.turn, criteria.turns) && within(item.position, criteria.positions);
}

export type Found = { type: "found"; item: Located; matched: boolean };
type Unavailable = { type: "unavailable"; ref: string };
export type Selection = { selected: (Found | Unavailable)[]; matchCount: number };

function groupKey(item: Located, context: Context) {
  if (context === "turn") return item.sourceId + ".T" + item.turn;
  if (context === "interaction" && item.kind === "feedback" && item.interaction)
    return item.interaction.counterpartRef;
  return item.ref;
}

export function withContext(items: Located[], matching: Located[], context: Context): Selection {
  const matched = new Set(matching);
  const groups = new Set(matching.map((item) => groupKey(item, context)));

  const selected = items
    .filter((item) => groups.has(groupKey(item, context)))
    .map((item) => ({ type: "found" as const, item, matched: matched.has(item) }));
  return { selected, matchCount: matching.length };
}

export function inCitedOrder(items: Located[], citations: Citation[], context: Context): Selection {
  const cited = new Set(citations.map(({ id, position }) => recordRef(id, position)));
  const available = new Map(items.map((item) => [item.ref, item]));
  const groups = Map.groupBy(items, (item) => groupKey(item, context));

  const keys = new Set<string>();
  for (const ref of cited) {
    const item = available.get(ref);
    keys.add(item ? groupKey(item, context) : ref);
  }

  const selected = [...keys].flatMap((key): Selection["selected"] => {
    const group = groups.get(key);
    if (!group) return [{ type: "unavailable", ref: key }];
    return group.map((item) => ({ type: "found", item, matched: cited.has(item.ref) }));
  });
  return { selected, matchCount: [...cited].filter((ref) => available.has(ref)).length };
}
