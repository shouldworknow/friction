import type { Evaluation } from "./evaluate.ts";

type Claims = NonNullable<ReturnType<Evaluation["byStatement"]["get"]>>;

function onlyClaim([claim, ...repeats]: Claims) {
  return repeats.length ? undefined : claim;
}

function sharedStatements(before: Evaluation, after: Evaluation) {
  return [...before.byStatement].flatMap(([statement, previous]) => {
    const current = after.byStatement.get(statement);
    return current ? [{ previous, current }] : [];
  });
}

export function compareCitations(before: Evaluation, after: Evaluation) {
  const shared = sharedStatements(before, after);
  const matches = shared.flatMap(({ previous, current }) => {
    const from = onlyClaim(previous);
    const to = onlyClaim(current);
    return from && to ? [{ from, to }] : [];
  });

  const changes = matches.map(({ from, to }) => {
    const previousIds = new Set(from.evidence);
    const currentIds = new Set(to.evidence);
    return {
      before: from.ref,
      after: to.ref,
      added: [...currentIds].filter((id) => !previousIds.has(id)),
      removed: [...previousIds].filter((id) => !currentIds.has(id)),
    };
  });

  return {
    matched: matches.length,
    ambiguous: shared.length - matches.length,
    changes: changes.filter(({ added, removed }) => added.length || removed.length),
  };
}
