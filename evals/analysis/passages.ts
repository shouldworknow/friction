import type { AnalysisResult } from "@friction/analysis";

type Title = { ref: string; statement: string; evidence?: undefined };
/** A title or Claim in the candidate analysis that a reviewer can quote. */
type Passage = Title | ReturnType<typeof claimsOf>[number];
type Quote = { ref: string; quote: string };
export type Passages = ReadonlyMap<string, Passage>;

export function claimsOf({ findings }: AnalysisResult) {
  return findings.flatMap((finding, i) =>
    finding.claims.map((claim, j) => ({ ...claim, ref: `F${i + 1}.C${j + 1}` })),
  );
}

export function passagesOf(analysis: AnalysisResult): Passages {
  const titles = analysis.findings.map(({ title }, i) => ({ ref: `F${i + 1}`, statement: title }));
  const passages: Passage[] = [...titles, ...claimsOf(analysis)];
  return new Map(passages.map((passage) => [passage.ref, passage]));
}

export function findPassage(passages: Passages, ref: string) {
  const passage = passages.get(ref);
  if (!passage) throw new Error(`Unknown candidate reference: ${ref}`);
  return passage;
}

export function quotedPassage(passages: Passages, { ref, quote }: Quote) {
  const passage = findPassage(passages, ref);
  if (!passage.statement.includes(quote)) throw new Error(`Quote does not occur in ${ref}`);
  return passage;
}

const numberWords = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
];

export function inWords(value: number) {
  return numberWords[value] ?? String(value);
}

function countSpans(statement: string, value: number) {
  const wholeWords = statement.matchAll(/(?<![\w-]|\d[.,])(?:\d+|[a-z]+)(?!\w|[.,]\d)/gi);
  return Array.from(wholeWords, ({ 0: word, index }) => ({
    word: word.toLowerCase(),
    start: index,
    end: index + word.length,
  })).filter(({ word }) => word === String(value) || word === numberWords[value]);
}

function quoteSpans(statement: string, quote: string) {
  const spans = [];
  let start = statement.indexOf(quote);
  while (start !== -1) {
    spans.push({ start, end: start + quote.length });
    start = statement.indexOf(quote, start + 1);
  }
  return spans;
}

// Look for the count in the whole statement, so that quoting "3 points" from "13 points" doesn't yield 3.
export function checkQuotedCount(passages: Passages, count: Quote & { value: number }) {
  const { statement } = quotedPassage(passages, count);
  const counts = countSpans(statement, count.value);

  const quoted = quoteSpans(statement, count.quote).some((quote) =>
    counts.some(({ start, end }) => start >= quote.start && end <= quote.end),
  );
  if (!quoted)
    throw new Error(`Count ${count.value} does not occur in the quote from ${count.ref}`);
}
