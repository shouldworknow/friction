import type { ImportedSession } from "@friction/analysis";
import { Record, Schema } from "effect";
import { findingDepartures } from "../change/score.ts";
import type { Prepared } from "./cases.ts";
import { packet, requireRecords, type Candidate } from "./packet.ts";
import { states } from "./passages.ts";
import { nothingToQuote, verdictsOf, type Question } from "./questions.ts";

const text = Schema.String.check(Schema.isPattern(/\S/));
const Judged = Schema.Struct({
  verdict: Schema.Union([text, Schema.Int]),
  passage: Schema.NullOr(Schema.Struct({ ref: text, quote: text })),
  reason: text,
  evidence: Schema.Array(text),
});
type Judged = typeof Judged.Type;

const readReply = Schema.decodeUnknownSync(
  Schema.Struct({ id: text, answers: Schema.Record(Schema.String, Judged) }),
  { onExcessProperty: "error" },
);

function quotedPassage({ passages }: Candidate, { verdict, passage }: Judged) {
  if (passage === null) {
    if (nothingToQuote.includes(String(verdict))) return undefined;
    throw new Error("Expected a quote");
  }
  const quoted = passages.get(passage.ref);
  if (!quoted?.text.includes(passage.quote))
    throw new Error(`Cannot find the quote in ${passage.ref}`);
  return { ...quoted, quote: passage.quote };
}
type Quoted = ReturnType<typeof quotedPassage>;

function checkCount(reference: number, { verdict }: Judged, quoted: Quoted) {
  if (typeof verdict !== "number") return "not stated";
  if (!quoted || !states(quoted.text, quoted.quote, verdict))
    throw new Error(`The quote doesn't state ${verdict}`);
  return verdict === reference ? "right" : `wrong, it is ${reference}`;
}

type SessionRecord = ImportedSession["records"][number];

/**
 * What a Claim about every session has to cite of each: one Record out of every list. Harbor answers
 * an assignment with the draft, so the answer shows what was saved as well as the call does.
 */
const needed = {
  reflections: (records: readonly SessionRecord[]) => [records.slice(-1)],
  assignments: (records: readonly SessionRecord[]) =>
    records.flatMap((call, index) =>
      call.record.kind === "action" && call.record.tool === "add_issues_to_cycle"
        ? [[call, ...records.filter(({ record }) => isAnswerTo(index + 1, record))]]
        : [],
    ),
};
const isAnswerTo = (position: number, record: SessionRecord["record"]) =>
  record.kind === "feedback" && record.actionPosition === position;

function checkCitations({ runs }: Prepared, what: keyof typeof needed, quoted: Quoted) {
  if (!quoted) return "not stated";
  const { evidence } = quoted;
  if (!evidence) throw new Error("Expected a Claim");
  const required = runs.flatMap(({ name, session }) =>
    needed[what](session.records).map((records) => ({ name, records })),
  );
  const missing = required.filter(
    ({ records }) => !records.some(({ ref }) => evidence.includes(ref)),
  );
  const cited = `cites ${required.length - missing.length} of ${required.length} ${what}`;
  const names = new Set(missing.map(({ name }) => name));
  return missing.length === 0 ? cited : `${cited}, not those of ${[...names].join(", ")}`;
}

/** Refuses a reason that refers to a part of the answer, a session or a Record that isn't there. */
function checkReason({ passages, refs }: Candidate, { runs }: Prepared, reason: string) {
  const known = new Set([...passages.keys(), ...refs, ...runs.map(({ session }) => session.id)]);
  const mentioned = reason.match(/\bsrc_[\w-]+(?:\.R\d+)?|\b(?:F|O)\d*\.[CES]\d+\b/g) ?? [];
  const unknown = mentioned.find((ref) => !known.has(ref));
  if (unknown) throw new Error(`The reason mentions an unknown ${unknown}`);
}

/** Refuses a review that quotes a Claim for its number, and then doesn't look at what it cites. */
function checkSameClaim(
  { passages }: Candidate,
  question: Question,
  answers: Readonly<Record<string, Judged>>,
  judged: Judged,
) {
  if (question.kind !== "citations" || !question.counts) return;
  const count = answers[question.counts]?.passage;
  if (!count || !passages.get(count.ref)?.evidence) return;
  if (judged.passage?.ref !== count.ref)
    throw new Error(`Expected the Claim quoted for ${question.counts}, ${count.ref},`);
}

/** What the script can tell about a verdict without a reviewer. */
function check(prepared: Prepared, candidate: Candidate, question: Question, judged: Judged) {
  const isNumber = question.kind === "count" && typeof judged.verdict === "number";
  if (!isNumber && !Object.hasOwn(verdictsOf(question), judged.verdict))
    throw new Error(`Unknown verdict "${judged.verdict}"`);

  requireRecords(candidate.refs, judged.evidence);
  checkReason(candidate, prepared, judged.reason);
  const quoted = quotedPassage(candidate, judged);
  if (question.kind === "count") return checkCount(question.reference, judged, quoted);
  if (question.kind === "citations") return checkCitations(prepared, question.required, quoted);
  return undefined;
}

/** What the reviewer got to read, if it was this answer with today's packet. */
function scopeOf(prepared: Prepared, candidate: Candidate, id: string) {
  const hasFacts = Object.values(prepared.questions).some(({ facts }) => facts);
  const scopes = hasFacts ? (["everything", "facts"] as const) : (["everything"] as const);
  return scopes.find((scope) => packet(prepared, candidate, scope).id === id);
}

export const isAbout = (prepared: Prepared, candidate: Candidate, review: unknown) =>
  scopeOf(prepared, candidate, readReply(review).id) !== undefined;

/** Checks a review against the answer it is about, and adds what the script can tell. */
export function readReview(prepared: Prepared, candidate: Candidate, value: unknown) {
  const { id, answers } = readReply(value);
  const scope = scopeOf(prepared, candidate, id);
  if (!scope)
    throw new Error(
      "This review is about another answer, or an older packet. Request a fresh one.",
    );

  const { questions } = packet(prepared, candidate, scope);
  const asked = new Set(questions.map(([key]) => key));
  const surplus = Object.keys(answers).find((key) => !asked.has(key));
  if (surplus) throw new Error(`Unknown question: ${surplus}`);

  return Record.fromEntries(
    questions.map(([key, question]) => {
      const judged = answers[key];
      if (!judged) throw new Error(`Missing question: ${key}`);
      // Without the Records there is nothing to cite.
      if (scope === "everything" && judged.evidence.length === 0)
        throw new Error(`Expected evidence for ${key}.`);
      try {
        checkSameClaim(candidate, question, answers, judged);
        return [key, { ...judged, checked: check(prepared, candidate, question, judged) }];
      } catch (error) {
        throw new Error(`${error instanceof Error ? error.message : "Unreadable"} for ${key}.`, {
          cause: error,
        });
      }
    }),
  );
}
export type Reviewed = ReturnType<typeof readReview>;

/** Where a Comparison departs from what is known about the Finding. No reviewer is needed. */
export function knownDepartures({ runs, compares }: Prepared, { answer }: Candidate) {
  if (!compares || !("comparison" in answer)) return [];
  const { effect, situations } = compares.expected;
  const names = runs.map(({ name, session }) => [session.id, name] as const);
  return findingDepartures(effect, situations, answer.comparison.finding).map((departure) =>
    names.reduce((said, [id, name]) => said.replaceAll(id, name), departure),
  );
}
