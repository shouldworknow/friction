import { Schema } from "effect";

const refsIn = Schema.decodeUnknownSync(
  Schema.Struct({
    records: Schema.Array(
      Schema.Struct({ ref: Schema.String, matched: Schema.optionalKey(Schema.Boolean) }),
    ),
  }),
);

export const refs = (page: unknown) => refsIn(page).records.map(({ ref }) => ref);

export const matchedRefs = (page: unknown) =>
  refsIn(page)
    .records.filter(({ matched }) => matched)
    .map(({ ref }) => ref);

export function overlappingCalls(id: string) {
  const ref = (position: number) => `${id}.R${position}`;
  return {
    id,
    request: ref(1),
    failedPlan: { action: ref(2), feedback: ref(5) },
    issue: { action: ref(3), feedback: ref(4) },
    plan: { action: ref(6), feedback: ref(7) },
    lookup: { action: ref(8), feedback: ref(9) },
    answer: ref(10),
    missing: ref(42),
  };
}

export function twoTurns(id: string) {
  const ref = (position: number) => `${id}.R${position}`;
  return {
    id,
    first: { request: ref(1), answer: ref(2) },
    second: { request: ref(3), answer: ref(4) },
  };
}
