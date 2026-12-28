import { recordRefStart, SourceId } from "@friction/sources/core";
import * as Schema from "effect/Schema";
import { checkCitations, Claims, nonBlankText } from "./analysis.ts";
import { analysisRequest, describeParts, length, onlyJson, sessions } from "./request.ts";
import type { SessionFinding } from "./session-findings.ts";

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

const belongsTo = (id: string, source: SourceId) => id.startsWith(recordRefStart(source));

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
/** What the analyst is told. Another number needs its word here, or this doesn't compile. */
const enoughInWords = ({ 3: "three" } as const)[enoughToAgree];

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

const comparing = {
  unit: sessions,
  approach: `change.json holds the change in the developer's own words, the Finding it was meant to address, and the sessions from before and after the change by ID. The description says what the developer intended, not what happened. Expect a change to miss its mark or to make something else worse as readily as it helps.

The sessions pursue different goals, so a problem that is missing from one may never have had a chance to appear there. Work in this order:
1. Name the situation in which the Finding can happen, narrowly enough that a session either met it or didn't.
2. Go through every session on both sides and decide whether it met that situation. Leave out those that didn't.
3. For each session that did, decide whether the Finding happened there. Apply the same standard before and after.
4. Look for Records from after the change that show an agent using or receiving what changed. A session after the change that shows no sign of it proves nothing about it.
5. Compare the two sides, and look for anything else that differs.`,
  answer: `Answer for the Finding in finding. Put anything else that got better or worse in others, and only if it matters to the agents or the developer and the change could plausibly have caused it. Most often others is empty. For each:
${describeParts<Difference>({
  effect: `improvement or regression only if the situation came up both before and after the change, it happened more or less often among those sessions, and a Record from after the change shows an agent using or receiving what changed. unchanged only if the situation came up in at least ${enoughInWords} sessions both before and after the change, it still happened, in the same share of them or as near to it as the number of sessions on the smaller side allows, and such a Record shows the change in use. Otherwise unclear. Only finding can be unchanged or unclear.`,
  title:
    "what got better or worse, in a short line that a developer understands without reading further. Leave doubts about the cause to wasItTheChange. When unchanged, say what still happens. When unclear, say what kept you from telling.",
  summary: "one sentence with the figures that matter.",
  situation: 'when it could have happened, as a short phrase that starts with "When".',
  sources:
    "every session where the situation came up, before and after, and no others. source is its ID. shown says whether what you count happened there. Count the same thing on both sides: for finding, what the Finding describes. note says in a few words what happened. evidence cites Records of that session alone.",
  whatHappened:
    "Claims about what the Records show on each side, and what the agents reported. Leave out causes and motives that no Record states.",
  wasItTheChange:
    "explanation says how likely the change is to be the cause, what else could be, and what to try if it fell short. When unchanged, it says instead why the change may have made no difference, and what to try next. evidence cites the Records from after the change that show it in use. Leave evidence empty only when none do.",
  whatWouldSettleIt: "only when unclear, what the developer could have an agent do to find out.",
})}

${onlyJson} ${length}`,
  check: {
    additions: "Do not add to others.",
    parts: `Then check what each difference counts. change.json holds the change in the developer's own words, the Finding it was meant to address, and the sessions from before and after it by ID. The description says what the developer intended, not what happened. Go through every session on both sides again: add to sources any where the situation came up that the draft missed, take out any where it didn't, and correct shown where the Records say otherwise, with one standard for both sides. Correct the title and summary to match. An improvement or a regression needs the situation on both sides, a different share of sessions where it happened, and a Record from after the change, cited in wasItTheChange, that shows an agent using or receiving what changed. An unchanged finding needs at least ${enoughInWords} sessions on both sides where the situation came up, the same share on both, or as near to it as the number of sessions on the smaller side allows, and such a Record too. A Finding that no longer happens isn't unchanged. If finding lacks what its effect needs, give it the effect whose needs it meets, or else make it unclear and say what would settle it. Take a difference out of others if it lacks any of these. Narrow wasItTheChange where it claims more than the Records allow.`,
  },
};

/** What a developer changed, and the Finding they hoped to do something about. */
export type Checked = { readonly finding: SessionFinding; readonly change: string };

export function comparisonRequest<T extends Schema.JsonObject>(
  records: T,
  sides: Sides,
  { finding, change }: Checked,
) {
  const request = analysisRequest(SessionsComparison, comparing, (comparison) => {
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
  });

  return { records, context: { "change.json": { change, finding, ...sides } }, request };
}
