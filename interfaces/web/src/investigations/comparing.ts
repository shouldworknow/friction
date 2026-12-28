import type {
  Comparison,
  Difference,
  Finding,
  Investigation,
  SourceSummary,
} from "../../contract.ts";
import type { Citing } from "./words.ts";
import { sourcesCited } from "./words.ts";

/** The Sources that show a Finding, without those that were removed. */
const showing = ({ sources }: Investigation, { whatHappened }: Finding) =>
  sourcesCited({ whatHappened, exceptions: [] }).flatMap(
    ({ source }) => sources[source - 1]?.summary ?? [],
  );

const startOf = ({ startedAt }: Pick<SourceSummary, "startedAt">) =>
  startedAt === null ? Number.NaN : Date.parse(startedAt);

const latest = (sources: readonly SourceSummary[]) =>
  Math.max(...sources.map(startOf).filter((start) => !Number.isNaN(start)));

/**
 * The Sources that can come from after a change that addresses a Finding: those that its
 * Investigation didn't examine and that didn't start before the ones that show it.
 */
export function sourcesSince(
  investigation: Investigation,
  finding: Finding,
  all: readonly SourceSummary[],
) {
  const examined = new Set(investigation.sources.map(({ id }) => id));
  const since = latest(showing(investigation, finding));
  return all.filter((source) => !examined.has(source.id) && !(startOf(source) <= since));
}

/** Of these Sources, those in which an agent used an MCP server that the Finding is about. */
export function likelyAffected(
  investigation: Investigation,
  finding: Finding,
  sources: readonly SourceSummary[],
) {
  const servers = new Set(showing(investigation, finding).flatMap((source) => source.servers));
  return sources.filter(
    (source) => servers.size === 0 || source.servers.some((server) => servers.has(server)),
  );
}

/** Those that an earlier comparison took, and any that came since. */
export function chosenAgain(
  { sources }: Pick<Comparison, "sources">,
  likely: readonly SourceSummary[],
): ReadonlySet<string> {
  const after = sources.filter(({ afterChange }) => afterChange);
  const until = latest(after.flatMap(({ summary }) => summary ?? []));
  const newer = likely.filter((source) => startOf(source) > until);
  return new Set([...after, ...newer].map(({ id }) => id));
}

const nameOfTab = {
  improvements: "Improvements",
  regressions: "Regressions",
  unchanged: "No change",
  unclear: "Can’t tell",
  sources: "Sources",
};
type TabName = keyof typeof nameOfTab;

export interface DifferencesTab {
  value: TabName;
  label: string;
  change?: "better" | "worse";
  differences: Difference[];
}

const tabFor = {
  improvement: "improvements",
  regression: "regressions",
  unchanged: "unchanged",
  unclear: "unclear",
} as const;

type Compared = Pick<Comparison, "differences">;

/**
 * What a change did, by whether it's for better or worse. Where it did neither to the Finding, that
 * comes first, and nobody looks for the others unless there are any.
 */
export function differencesTabs({ differences }: Compared): DifferencesTab[] {
  const tab = (effect: Difference["effect"]) => ({
    value: tabFor[effect],
    label: nameOfTab[tabFor[effect]],
    differences: differences.filter((difference) => difference.effect === effect),
  });
  const neither = [tab("unchanged"), tab("unclear")].filter((one) => one.differences.length > 0);
  const changed = [
    { ...tab("improvement"), change: "better" as const },
    { ...tab("regression"), change: "worse" as const },
  ];
  const nothingElse = neither.length > 0 && changed.every((one) => one.differences.length === 0);
  return nothingElse ? neither : [...neither, ...changed];
}

/** The tab that an address names, or else the one that answers for the Finding. */
export function openedTab(comparison: Compared, asked: string | undefined): TabName {
  const [answer] = comparison.differences;
  const tabs = [...differencesTabs(comparison).map(({ value }) => value), "sources" as const];
  return tabs.find((value) => value === asked) ?? (answer ? tabFor[answer.effect] : "sources");
}

/** What the open tab cites. */
export const citingInTab = (comparison: Compared, asked: string | undefined) => {
  const opened = openedTab(comparison, asked);
  const tab = differencesTabs(comparison).find(({ value }) => value === opened);
  return citingIn(tab ? tab.differences : []);
};

/** What a comparison says, as its evidence is stepped through. */
export const citingIn = (differences: readonly Difference[]): Citing => ({
  whatHappened: differences.flatMap(({ whatHappened, wasItTheChange }) => [
    ...whatHappened,
    { statement: wasItTheChange.explanation, cited: wasItTheChange.cited },
  ]),
  exceptions: [],
});
