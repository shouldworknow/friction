import { expect, test } from "vite-plus/test";
import type { Difference, Finding, Investigation, SourceSummary } from "../../contract.ts";
import {
  chosenAgain,
  citingIn,
  citingInTab,
  differencesTabs,
  likelyAffected,
  openedTab,
  sourcesSince,
} from "./comparing.ts";
import { recordsCited } from "./words.ts";

const source = (id: string, day: number | null, servers = ["harbor"]): SourceSummary => ({
  id,
  title: id,
  agent: "codex",
  servers,
  records: 4,
  calls: 2,
  failedCalls: 0,
  startedAt: day === null ? null : `2026-12-${day}T10:00:00.000Z`,
});

/** Shown by its first two Sources, and not by its third, which started later. */
const finding: Finding = {
  title: "Agents guess",
  summary: "Two guessed.",
  whatHappened: [
    {
      statement: "Two guessed.",
      cited: [
        { source: 1, records: [2] },
        { source: 2, records: [2] },
      ],
    },
  ],
  exceptions: [{ statement: "One looked.", cited: [{ source: 3, records: [2] }] }],
  whyItMatters: "It costs a call.",
  whatMightHelp: null,
};

const examined = (summaries: (SourceSummary | null)[], afterChange = false) =>
  summaries.map((summary, index) => ({
    id: summary?.id ?? `gone-${index}`,
    records: 4,
    summary,
    afterChange,
  }));

const investigation = (sources: Investigation["sources"]): Investigation => ({
  kind: "question",
  id: "inv_1",
  question: null,
  analyst: "claude",
  progress: "finished",
  startedAt: "2026-12-26T10:00:00.000Z",
  sources,
  underWay: null,
  checks: [],
  findings: [finding],
});

const before = investigation(examined([source("a", 10), source("b", 12), source("c", 20)]));
const ids = (sources: readonly SourceSummary[]) => sources.map(({ id }) => id);

test("a change can show in Sources that started after the ones that show the Finding", () => {
  const all = [
    source("a", 10),
    source("c", 20),
    source("earlier", 11),
    source("later", 13),
    source("undated", null),
  ];

  expect(ids(sourcesSince(before, finding, all))).toEqual(["later", "undated"]);
});

test("without the Sources that show the Finding, any other can come from after the change", () => {
  const gone = investigation(examined([null, null, source("c", 20)]));
  const all = [source("earlier", 1, ["shop"]), source("c", 20)];

  expect(ids(sourcesSince(gone, finding, all))).toEqual(["earlier"]);
  expect(ids(likelyAffected(gone, finding, all))).toEqual(["earlier", "c"]);
});

test("a change likely shows where an agent used the Finding's MCP server", () => {
  const all = [source("same", 13, ["github", "harbor"]), source("other", 13, ["github"])];

  expect(ids(likelyAffected(before, finding, all))).toEqual(["same"]);
});

test("comparing again keeps what was chosen, and adds only what came since", () => {
  const sources = [
    ...examined([source("a", 10), source("b", 12), source("c", 20)]),
    ...examined([source("chosen", 21), source("last", 23)], true),
  ];
  const likely = [source("left-out", 22), source("last", 23), source("new", 24)];

  expect([...chosenAgain({ sources }, likely)]).toEqual(["chosen", "last", "new"]);
});

const difference = (effect: Difference["effect"], record: number): Difference => ({
  effect,
  title: effect,
  summary: "",
  situation: "When dates overlapped",
  before: { shown: 1, cameUp: 1, examined: 1 },
  after: { shown: 0, cameUp: 1, examined: 1 },
  sources: [],
  whatHappened: [{ statement: "It did.", cited: [{ source: 1, records: [record] }] }],
  wasItTheChange: { explanation: "Probably.", cited: [{ source: 2, records: [record] }] },
  whatWouldSettleIt: null,
});
const comparison = (...effects: Difference["effect"][]) => ({
  change: "It names the day.",
  finding: null,
  baselineRemoved: 0,
  differences: effects.map((effect, index) => difference(effect, index + 1)),
});

test.for([
  [["improvement"], ["improvements 1", "regressions 0"], "improvements"],
  [["regression", "improvement"], ["improvements 1", "regressions 1"], "regressions"],
  [["unchanged"], ["unchanged 1"], "unchanged"],
  [["unclear"], ["unclear 1"], "unclear"],
  [["unclear", "regression"], ["unclear 1", "improvements 0", "regressions 1"], "unclear"],
] as const)("%j opens on what happened to the Finding", ([effects, tabs, opened]) => {
  const compared = comparison(...effects);

  const shown = differencesTabs(compared).map((tab) => `${tab.value} ${tab.differences.length}`);
  expect(shown).toEqual(tabs);
  expect(openedTab(compared, undefined)).toBe(opened);
});

test("an address opens the tab it names, if there is one", () => {
  expect(openedTab(comparison("improvement"), "sources")).toBe("sources");
  expect(openedTab(comparison("unclear"), "regressions")).toBe("unclear");
});

test("the evidence of several differences is stepped through in their order", () => {
  const { differences } = comparison("improvement", "improvement");

  expect(recordsCited(citingIn(differences))).toEqual([
    { source: 1, record: 1 },
    { source: 2, record: 1 },
    { source: 1, record: 2 },
    { source: 2, record: 2 },
  ]);
});

test("a tab steps through the evidence of its own differences", () => {
  const compared = comparison("improvement", "regression");

  expect(recordsCited(citingInTab(compared, "regressions"))).toEqual([
    { source: 1, record: 2 },
    { source: 2, record: 2 },
  ]);
  expect(recordsCited(citingInTab(compared, "sources"))).toEqual([]);
});

test("a comparison that found no differences opens on its Sources", () => {
  expect(openedTab(comparison(), undefined)).toBe("sources");
});

test("comparing again keeps a chosen Source that was removed since", () => {
  const sources = examined([null, source("chosen", 21)], true);

  expect([...chosenAgain({ sources }, [source("new", 24)])]).toEqual(["gone-0", "chosen", "new"]);
});
