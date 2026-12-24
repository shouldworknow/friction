import { Schema } from "effect";

const refsIn = Schema.decodeUnknownSync(
  Schema.Struct({
    records: Schema.Array(
      Schema.Struct({ ref: Schema.String, matched: Schema.optionalKey(Schema.Boolean) }),
    ),
  }),
);

/** The Records on a page, in order. */
export const refs = (page: unknown) => refsIn(page).records.map(({ ref }) => ref);

/** The Records on a page that matched, without those added as context. */
export const matchedRefs = (page: unknown) =>
  refsIn(page)
    .records.filter(({ matched }) => matched)
    .map(({ ref }) => ref);

/** Names the Records of `multiServer()`, whose first two calls overlap. */
export function overlappingCalls(id: string) {
  const ref = (position: number) => id + ".R" + position;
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

/** Names the Records of a conversation of two turns, without calls. */
export function twoTurns(id: string) {
  const ref = (position: number) => id + ".R" + position;
  return {
    id,
    first: { request: ref(1), answer: ref(2) },
    second: { request: ref(3), answer: ref(4) },
  };
}
