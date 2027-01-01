import type {
  Claim,
  Difference,
  SessionFinding,
  SessionsComparison,
} from "@friction/analysis/core";

export type Answer =
  | { readonly findings: readonly SessionFinding[] }
  | { readonly comparison: SessionsComparison };

/** Part of an answer that a reviewer can quote, with what it cites. */
type Passage = { readonly text: string; readonly evidence?: readonly string[] };
type Passages = ReadonlyMap<string, Passage>;

type Entry = [ref: string, passage: Passage];

const numbered = (ref: string, claims: readonly Claim[]) =>
  claims.map(({ statement: text, evidence }, index): Entry => [
    `${ref}${index + 1}`,
    { text, evidence },
  ]);

const stated = (ref: string, text: string | null): Entry[] =>
  text === null ? [] : [[ref, { text }]];

const ofFinding = (finding: SessionFinding, index: number): Entry[] => {
  const ref = `F${index + 1}`;
  return [
    ...stated(ref, finding.title),
    ...stated(`${ref}.summary`, finding.summary),
    ...numbered(`${ref}.C`, finding.whatHappened),
    ...numbered(`${ref}.E`, finding.exceptions),
    ...stated(`${ref}.matters`, finding.whyItMatters),
    ...stated(`${ref}.help`, finding.whatMightHelp),
  ];
};

function ofDifference(ref: string, difference: Difference): Entry[] {
  const { effect, title, summary, situation, sources, whatHappened, wasItTheChange } = difference;
  const judged = sources.map(({ source, shown, note, evidence }) => ({
    statement: `${source}: ${shown ? "happened" : "didn't happen"}. ${note}`,
    evidence,
  }));
  return [
    ...stated(ref, title),
    ...stated(`${ref}.effect`, `${effect}. ${situation}`),
    ...stated(`${ref}.summary`, summary),
    ...numbered(`${ref}.S`, judged),
    ...numbered(`${ref}.C`, whatHappened),
    [`${ref}.cause`, { text: wasItTheChange.explanation, evidence: wasItTheChange.evidence }],
    ...stated(`${ref}.settle`, effect === "unclear" ? difference.whatWouldSettleIt : null),
  ];
}

/** Everything an answer says, each part under a ref of its own. */
export const passagesOf = (answer: Answer): Passages =>
  new Map(
    "findings" in answer
      ? answer.findings.flatMap(ofFinding)
      : [answer.comparison.finding, ...answer.comparison.others].flatMap((difference, index) =>
          ofDifference(index === 0 ? "F" : `O${index}`, difference),
        ),
  );

const numberWords = "zero one two three four five six seven eight nine ten".split(" ");

/** Whether a quote states this number. "3 points" taken from "13 points" doesn't state 3. */
export function states(text: string, quote: string, value: number) {
  const forms = [String(value), numberWords[value]].filter((form) => form !== undefined);
  const whole = new RegExp(`(?<![\\w-]|\\d[.,])(?:${forms.join("|")})(?!\\w|[.,]\\d)`, "gi");
  // The same words can occur more than once, such as "8 points" in "18 points, including 8 points".
  const starts = Array.from(text, (_, index) => index).filter((at) => text.startsWith(quote, at));
  return [...text.matchAll(whole)].some(({ 0: word, index }) =>
    starts.some((at) => index >= at && index + word.length <= at + quote.length),
  );
}
