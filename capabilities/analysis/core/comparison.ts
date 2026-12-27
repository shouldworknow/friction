import { SourceId } from "@friction/sources/core";
import * as Schema from "effect/Schema";
import { checkCitations, Claims, nonBlankText } from "./analysis.ts";

const Evidence = Schema.Array(nonBlankText);

const about = {
  title: nonBlankText,
  /** What happened in one sentence, for a list. */
  summary: nonBlankText,
  /** When it could have happened, such as "When dates overlapped". */
  situation: nonBlankText,
  /** Each Source where the situation came up, before and after the Change. The others don't count. */
  sources: Schema.Array(
    Schema.Struct({
      source: SourceId,
      /** Whether what the title counts happened there. */
      shown: Schema.Boolean,
      /** What happened there, in a few words. */
      note: nonBlankText,
      evidence: Evidence.check(Schema.isMinLength(1)),
    }),
  ),
  whatHappened: Claims,
  /**
   * How likely the Change is to be the cause, or why it made no difference, with later Records that
   * show Actors using it.
   */
  wasItTheChange: Schema.Struct({ explanation: nonBlankText, evidence: Evidence }),
};

/** Something that got better or worse. */
const Told = Schema.Struct({
  effect: Schema.Literals(["improvement", "regression"]),
  ...about,
});
/** It happens as often as before, though Actors used the Change. */
const Unchanged = Schema.Struct({ effect: Schema.Literal("unchanged"), ...about });
/** The Records don't show which way it went. */
const Untold = Schema.Struct({
  effect: Schema.Literal("unclear"),
  ...about,
  /** What a developer could do to find out. */
  whatWouldSettleIt: nonBlankText,
});

/** What a Change did to a Finding, and what else differs between the Sources before and after it. */
export const SessionsComparison = Schema.Struct({
  finding: Schema.Union([Told, Unchanged, Untold]),
  /** Only what got better or worse, so nobody reads about differences that mean nothing. */
  others: Schema.Array(Told),
});
export type SessionsComparison = typeof SessionsComparison.Type;
export type Difference = SessionsComparison["finding"];

/** Every Source that a Comparison examines, on either side of the Change. */
export type Sides<Item = SourceId> = {
  readonly before: readonly Item[];
  readonly after: readonly Item[];
};

/** Of the Sources examined, where it could have happened and where it did. */
export type Counts = {
  readonly shown: number;
  readonly cameUp: number;
  readonly examined: number;
};

/** How often it happened on each side, among the Sources where it could have. */
export function countsOf({ sources }: Pick<Difference, "sources">, { before, after }: Sides) {
  const among = (side: readonly SourceId[]): Counts => {
    const met = sources.filter(({ source }) => side.includes(source));
    const shown = met.filter((source) => source.shown);
    return { shown: shown.length, cameUp: met.length, examined: side.length };
  };
  return { before: among(before), after: among(after) };
}

const strict = { onExcessProperty: "error" } as const;
const decode = Schema.decodeUnknownSync(SessionsComparison, strict);

const belongsTo = (id: string, source: SourceId) => id.startsWith(`${source}.R`);

function checkSources({ title, sources }: Difference, { before, after }: Sides) {
  const judged = new Set<SourceId>();
  for (const { source, evidence } of sources) {
    if (!before.includes(source) && !after.includes(source))
      throw new Error(`Unknown Source: ${source}`);
    if (judged.has(source)) throw new Error(`"${title}" judges ${source} more than once.`);
    if (!evidence.every((id) => belongsTo(id, source)))
      throw new Error(`"${title}" must cite its own Records for ${source}.`);
    judged.add(source);
  }
}

/** Fewer Sources than this on either side can agree by chance. */
const enoughToAgree = 3;

function checkUnchanged(title: string, before: Counts, after: Counts) {
  if (Math.min(before.cameUp, after.cameUp) < enoughToAgree)
    throw new Error(
      `"${title}" must come up in at least ${enoughToAgree} Sources before and after the Change.`,
    );
  if (before.shown === 0 || after.shown === 0)
    throw new Error(`"${title}" must happen both before and after the Change.`);
  // One Source more or fewer on the smaller side would bring the shares no closer. They are
  // multiplied out to compare them without rounding.
  const apart = Math.abs(before.shown * after.cameUp - after.shown * before.cameUp);
  if (2 * apart > Math.max(before.cameUp, after.cameUp))
    throw new Error(`"${title}" isn't as common after the Change as before.`);
}

function checkChanged(title: string, before: Counts, after: Counts) {
  if (before.cameUp === 0 || after.cameUp === 0)
    throw new Error(`"${title}" must come up both before and after the Change.`);
  if (before.shown * after.cameUp === after.shown * before.cameUp)
    throw new Error(`"${title}" is as common after the Change as before.`);
}

// An absence looks like an Improvement, and so does a small sample. These keep the analyst from
// naming an effect that its own counts rule out. Which way it went stays the analyst's call: more of
// what a Finding describes can be better.
function checkEffect(difference: Difference, sides: Sides) {
  const { effect, title, wasItTheChange } = difference;
  if (effect === "unclear") return;
  const { before, after } = countsOf(difference, sides);
  const check = effect === "unchanged" ? checkUnchanged : checkChanged;
  check(title, before, after);
  if (!wasItTheChange.evidence.some((id) => sides.after.some((source) => belongsTo(id, source))))
    throw new Error(`"${title}" must cite a Record that shows the Change in use.`);
}

export function comparisonRequest<T extends Schema.JsonObject>(records: T, sides: Sides) {
  function validate(value: unknown) {
    const comparison = decode(value);
    for (const difference of [comparison.finding, ...comparison.others]) {
      const { sources, whatHappened, wasItTheChange } = difference;
      const cited = [...sources, wasItTheChange].map(({ evidence }) => ({
        statement: difference.title,
        evidence,
      }));
      checkSources(difference, sides);
      checkCitations([...whatHappened, ...cited], records);
      checkEffect(difference, sides);
    }
    return comparison;
  }

  const { schema } = Schema.toJsonSchemaDocument(SessionsComparison, strict);
  return { records, request: { kind: "compare-sessions", schema, validate } } as const;
}
