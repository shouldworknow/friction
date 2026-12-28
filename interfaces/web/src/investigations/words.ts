import type {
  CitedSource,
  Claim,
  Finding,
  Investigation,
  InvestigationSummary,
  SourceSummary,
} from "../../contract.ts";
import { count, sourceName } from "../sources/words.ts";

/**
 * An Investigation is known by the change that it checks, or by its question. Without one, by what
 * an analyst is asked then.
 */
export const nameOf = (investigation: Investigation | InvestigationSummary) =>
  investigation.kind === "comparison"
    ? investigation.change
    : (investigation.question ?? "What helps agents, and what gets in their way?");

/** What cites Records: a Finding, or the differences that a change made. */
export type Citing = Pick<Finding, "whatHappened" | "exceptions">;

/** Tells where Records are cited, without naming one twice. */
const citedIn = (claims: readonly Claim[]) => claims.flatMap(({ cited }) => cited);

/** For each Source of the Investigation, in order, whether it shows what the Finding says. */
export function occurrences({ whatHappened }: Citing, { sources }: Investigation) {
  const showing = new Set(citedIn(whatHappened).map(({ source }) => source));
  return sources.map((_, index) => showing.has(index + 1));
}

const evidence = {
  support: "Supports it",
  exception: "Exception",
  both: "Supports it, with an exception",
};

/** The Sources that a Finding cites, in order, each with what it shows. */
export function sourcesCited({ whatHappened, exceptions }: Citing) {
  const supporting = new Set(citedIn(whatHappened).map(({ source }) => source));
  const excepting = new Set(citedIn(exceptions).map(({ source }) => source));
  return [...new Set([...supporting, ...excepting])]
    .toSorted((a, b) => a - b)
    .map((source) => {
      if (!excepting.has(source)) return { source, shows: evidence.support };
      return { source, shows: supporting.has(source) ? evidence.both : evidence.exception };
    });
}

/** One cited Record. */
export interface Cited {
  source: number;
  record: number;
}

/** Every cited Record, in the order of the Claims, each once. */
export function recordsCited({ whatHappened, exceptions }: Citing): Cited[] {
  const all = citedIn([...whatHappened, ...exceptions]).flatMap(({ source, records }) =>
    records.map((record) => ({ source, record })),
  );
  return all.filter((cited, index) => all.findIndex(isSame(cited)) === index);
}

export const isSame =
  ({ source, record }: Cited) =>
  (other: Cited) =>
    other.source === source && other.record === record;

/** Parts a sentence from its full stop, so that citations come before it, as in writing. */
export function beforeFullStop(statement: string) {
  const said = statement.trimEnd();
  return said.endsWith(".") && !said.endsWith("..")
    ? { said: said.slice(0, -1), stop: "." }
    : { said, stop: "" };
}

/** What the analyst wrote, by paragraph. */
export const paragraphs = (written: string) =>
  written.split("\n").filter((paragraph) => paragraph.trim() !== "");

export const sourceLabel = ({ source }: Pick<CitedSource, "source">) => ({
  label: `S${source}`,
  name: `Source ${source}`,
});

/** The Sources whose name or MCP servers hold every word of a search. */
export function matching(sources: readonly SourceSummary[], query: string) {
  const words = query.toLowerCase().split(/\s+/);
  return sources.filter((source) => {
    const text = [sourceName(source), ...source.servers].join(" ").toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

export function howMany(ids: readonly string[], chosen: ReadonlySet<string>) {
  const some = ids.filter((id) => chosen.has(id)).length;
  if (some === 0) return "none";
  return some === ids.length ? "all" : "some";
}

export function withChoice(chosen: ReadonlySet<string>, ids: readonly string[], on: boolean) {
  const others = [...chosen].filter((id) => !ids.includes(id));
  return new Set(on ? [...others, ...ids] : others);
}

/** How long something took or has been going, as a person would say it. */
export function roughly(seconds: number) {
  if (seconds < 60) return "under a minute";
  return count(Math.floor(seconds / 60), "minute");
}

/** The Finding that an Investigation counts from 1, if both are there. */
export const findingAt = (investigation: Investigation | null | undefined, number: number) =>
  investigation?.kind === "question" ? investigation.findings[number - 1] : undefined;

/** The Source that citations count from 1. */
export const sourceAt = (investigation: Investigation, number: number) =>
  investigation.sources[number - 1]?.id ?? "";

/** Whether a Source that citations count from 1 has been removed. */
export const isRemoved = ({ sources }: Investigation, number: number) =>
  sources[number - 1]?.summary === null;

const spelled = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const inWords = (amount: number) => spelled[amount] ?? `${amount}`;
const capitalized = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);
const listed = new Intl.ListFormat("en-GB");

/** What nobody can check any more because Sources were removed, if any were. */
export function whatIsGone(citing: Citing, investigation: Investigation, what = "this finding") {
  const cited = sourcesCited(citing).map(({ source }) => source);
  const gone = cited.filter((source) => isRemoved(investigation, source));
  if (gone.length === 0) return undefined;
  if (gone.length === cited.length)
    return {
      title:
        gone.length === 1 ? "The only cited source was removed" : "Every cited source was removed",
      meaning: `What ${what} says can’t be checked any more.`,
    };
  return {
    title:
      gone.length === 1
        ? `One of the ${inWords(cited.length)} cited sources was removed`
        : `${capitalized(inWords(gone.length))} of the ${inWords(cited.length)} cited sources were removed`,
    meaning: `What ${what} says about ${listed.format(gone.map((source) => sourceLabel({ source }).label))} can’t be checked any more.`,
  };
}
