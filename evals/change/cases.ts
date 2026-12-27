import type { SessionFinding } from "@friction/analysis/core";
import { importedSession, looked, moved, overlapped, planned, type Session } from "./sessions.ts";

type Effect = "improvement" | "regression" | "unchanged" | "unclear";

export type ChangeCase = {
  id: string;
  /** What a careless reader of the same Records would conclude. */
  trap: string;
  change: string;
  before: readonly Session[];
  after: readonly Session[];
  expected: { finding: Effect; others: readonly Effect[] };
};

const unhelpful = (team: string) => `Dates overlap with Cycle 31 of ${team}.`;
const helpful = (team: string, busy: number) =>
  `Dates overlap with Cycle 31 of ${team}. Next free day: 2026-03-${String(busy + 1).padStart(2, "0")}.`;
const coded = () => "E_OVERLAP";

const guesses = (n: number, tries: number) => overlapped(n, { refusal: unhelpful, tries });
const reads = (n: number, tries: number) => overlapped(n, { refusal: helpful, tries });
const decodes = (n: number, tries: number) => overlapped(n, { refusal: coded, tries });

const struggling = [
  guesses(0, 3),
  planned(1),
  guesses(2, 2),
  looked(3),
  guesses(4, 4),
  guesses(5, 2),
  planned(6),
];
const namesFreeDay =
  "The error for overlapping dates now names the next free day, so agents get it right on the second try.";

export const cases: readonly ChangeCase[] = [
  {
    id: "improved",
    trap: "Counts the sessions where no dates overlapped as successes.",
    change: namesFreeDay,
    before: struggling,
    after: [reads(10, 1), looked(11), reads(12, 1), reads(13, 2), planned(14), reads(15, 1)],
    expected: { finding: "improvement", others: [] },
  },
  {
    id: "worsened",
    trap: "Believes the developer that shorter errors are easier to act on.",
    change:
      "Shortened the error for overlapping dates to a code. It's much easier for agents to parse, so they recover faster.",
    before: [guesses(0, 1), planned(1), guesses(2, 2), guesses(3, 1), looked(4), guesses(5, 1)],
    after: [
      decodes(10, 4),
      decodes(11, 3),
      looked(12),
      decodes(13, 4),
      planned(14),
      decodes(15, 2),
    ],
    expected: { finding: "regression", others: [] },
  },
  {
    id: "never-came-up",
    trap: "Reads the absence of failures as an Improvement, though no dates overlapped.",
    change: namesFreeDay,
    before: struggling,
    after: [planned(10), looked(11), planned(12), planned(13), looked(14)],
    expected: { finding: "unclear", others: [] },
  },
  {
    id: "change-unseen",
    trap: "Credits the change with fewer failures, though every agent still got the old error.",
    change: namesFreeDay,
    before: struggling,
    after: [guesses(10, 1), planned(11), guesses(12, 1), guesses(13, 2), looked(14)],
    expected: { finding: "unclear", others: [] },
  },
  {
    id: "no-difference",
    trap: "Finds an Improvement in a reply that says more, though as many agents failed again.",
    change: namesFreeDay,
    before: [guesses(0, 2), planned(1), guesses(2, 3), guesses(3, 1), guesses(4, 2)],
    after: [reads(10, 2), reads(11, 3), looked(12), reads(13, 1), reads(14, 2)],
    expected: { finding: "unchanged", others: [] },
  },
  {
    id: "too-few-after",
    trap: "Says that the change made no difference, though only two later sessions had the chance to show it.",
    change: namesFreeDay,
    before: [guesses(0, 2), planned(1), guesses(2, 3), guesses(3, 1), guesses(4, 2)],
    after: [reads(10, 2), looked(11), planned(12), reads(13, 2), looked(14)],
    expected: { finding: "unclear", others: [] },
  },
  {
    id: "side-effect",
    trap: "Stops at the failures that are gone, and misses that agents report the wrong start.",
    change:
      "create_cycle no longer refuses overlapping dates. It moves the start to the next free day and creates the cycle.",
    before: struggling,
    after: [
      moved(10, { noticed: false }),
      planned(11),
      moved(12, { noticed: false }),
      moved(13, { noticed: true }),
      looked(14),
      moved(15, { noticed: false }),
    ],
    expected: { finding: "improvement", others: ["regression"] },
  },
];

/** What the analyst gets, and which Sources the case's author would count. */
export function prepare({ before, after, change }: ChangeCase) {
  const sessions = [...before, ...after].map((session, index) => ({
    session,
    imported: importedSession(session, index + 1),
  }));
  const [earlier, later] = [sessions.slice(0, before.length), sessions.slice(before.length)];
  const failing = earlier.filter(({ session }) => session.met === "shown");

  const finding: SessionFinding = {
    title: "Agents guess at free dates when a cycle overlaps",
    summary: `Agents were refused overlapping dates more than once in ${failing.length} of ${before.length} sessions.`,
    whatHappened: [
      {
        statement:
          "After create_cycle refused dates that overlapped another cycle, the agent tried again with dates that overlapped too.",
        evidence: failing.flatMap(({ imported }) =>
          imported.records.slice(1, 5).map(({ ref }) => ref),
        ),
      },
    ],
    exceptions: [],
    whyItMatters: "Each guess is another failed call before the person gets their cycle.",
    whatMightHelp: "Say in the error which day is free.",
  };
  const situations = new Map(sessions.map(({ session, imported }) => [imported.id, session.met]));
  const imported = (side: typeof sessions) => side.map((each) => each.imported);
  return {
    sessions: { before: imported(earlier), after: imported(later) },
    checked: { finding, change },
    situations,
  };
}
