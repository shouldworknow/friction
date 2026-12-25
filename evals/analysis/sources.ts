import type { AnalysisResult } from "@friction/analysis";

type Title = { ref: string; statement: string; evidence?: undefined };
type Source = Title | ReturnType<typeof claimsOf>[number];
type Quote = { ref: string; quote: string };
export type Sources = ReadonlyMap<string, Source>;

export function claimsOf({ findings }: AnalysisResult) {
  return findings.flatMap((finding, i) =>
    finding.claims.map((claim, j) => ({ ...claim, ref: `F${i + 1}.C${j + 1}` })),
  );
}

export function sourcesOf(analysis: AnalysisResult): Sources {
  const titles = analysis.findings.map(({ title }, i) => ({ ref: `F${i + 1}`, statement: title }));
  const sources: Source[] = [...titles, ...claimsOf(analysis)];
  return new Map(sources.map((source) => [source.ref, source]));
}

export function findSource(sources: Sources, ref: string) {
  const source = sources.get(ref);
  if (!source) throw new Error(`Unknown candidate reference: ${ref}`);
  return source;
}

export function quotedSource(sources: Sources, { ref, quote }: Quote) {
  const source = findSource(sources, ref);
  if (!source.statement.includes(quote)) throw new Error(`Quote does not occur in ${ref}`);
  return source;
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
export function checkQuotedCount(sources: Sources, count: Quote & { value: number }) {
  const { statement } = quotedSource(sources, count);
  const counts = countSpans(statement, count.value);

  const quoted = quoteSpans(statement, count.quote).some((quote) =>
    counts.some(({ start, end }) => start >= quote.start && end <= quote.end),
  );
  if (!quoted)
    throw new Error(`Count ${count.value} does not occur in the quote from ${count.ref}`);
}
