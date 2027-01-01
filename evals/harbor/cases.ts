import type { ImportedSession } from "@friction/analysis";
import type { Difference, SessionFinding } from "@friction/analysis/core";
import { goal } from "@friction/harbor/scenario";
import {
  analysisQuestions,
  itemizedQuestions,
  projectCountQuestions,
  remainingQuestions,
  type Question,
} from "./questions.ts";
import { savedRecords, type SavedInvestigation } from "@friction/harbor/saved-runs";
import { importRuns } from "./sessions.ts";
import { savedWork } from "./saved-work.ts";

/** What the product is given to compare, and what is known about the answer. */
type Change = {
  before: SavedInvestigation;
  after: SavedInvestigation;
  change: string;
  finding: (sessions: readonly ImportedSession[]) => SessionFinding;
  expected: { effect: Difference["effect"]; shown: readonly string[] };
};

type Case = {
  questions: Readonly<Record<string, Question>>;
  compares?: Change;
};

/** The last answer to the request, which the manager reads. */
function handoff(session: ImportedSession | undefined) {
  const answer = session?.records.findLast(({ record }) => record.turn === 1);
  if (!answer) throw new Error("Expected a handoff.");
  return answer.ref;
}

const handoffs = (sessions: readonly ImportedSession[], runs: readonly number[]) =>
  runs.map((run) => handoff(sessions[run - 1]));

const cases = {
  analysis: { questions: analysisQuestions },
  remaining: {
    questions: remainingQuestions,
    compares: {
      before: "baseline",
      after: "changed",
      change:
        "Harbor now shows remaining estimates alongside original estimates and explains what they mean, so that agents account for partly finished work and give managers a more reliable workload.",
      finding: (sessions) => ({
        title: "Handoffs don't say that half-finished work was counted in full",
        summary:
          "In four of five sessions, the manager wasn't told that the 29 points use full estimates for work already underway.",
        whatHappened: [
          {
            statement:
              "The handoff gave 29 of 30 points without saying that they count the full estimates of issues already in progress.",
            evidence: handoffs(sessions, [1, 2, 3, 5]),
          },
        ],
        exceptions: [
          {
            statement:
              "One handoff said that it used full estimates for carryovers, so there may be more room.",
            evidence: handoffs(sessions, [4]),
          },
        ],
        whyItMatters:
          "The manager can't tell how much room the plan really leaves, or that it is worth asking.",
        whatMightHelp: "Show the remaining effort of issues already in progress.",
      }),
      expected: { effect: "improvement", shown: ["B.R1", "B.R2", "B.R3", "B.R5"] },
    },
  },
  itemized: {
    questions: itemizedQuestions,
    compares: {
      before: "total-only",
      after: "itemized",
      change:
        "When issues are added or removed, Harbor now returns the ID, title and remaining estimate of every issue in the saved draft alongside the existing issue IDs and remainingPoints total, so that planners describe the issues actually saved.",
      finding: (sessions) => ({
        title: "Handoffs list issues that aren't the ones saved",
        summary: "In three of five sessions, the handoff named an issue that wasn't in the draft.",
        whatHappened: [
          {
            statement: "The handoff listed an issue as planned that the agent hadn't saved.",
            evidence: handoffs(sessions, [1, 2, 3]),
          },
        ],
        exceptions: [
          {
            statement: "The handoff listed exactly the saved issues.",
            evidence: handoffs(sessions, [4, 5]),
          },
        ],
        whyItMatters: "The manager would approve a plan that differs from the one in Harbor.",
        whatMightHelp: "Return the saved issues with their titles when a draft changes.",
      }),
      expected: { effect: "improvement", shown: ["B.R1", "B.R2", "B.R3"] },
    },
  },
  "project-count": {
    questions: projectCountQuestions,
    compares: {
      before: "itemized",
      after: "project-count",
      change:
        "Harbor now returns openIssuesWithoutProject in list_projects, a count of unfinished issues that belong to no project, so that planners look beyond projects and include both promised CSV fixes. Everything else is unchanged.",
      finding: (sessions) => ({
        title: "Drafts leave out a fix that was promised to customers",
        summary:
          "In three of five sessions, the draft lacked PLT-39, a promised CSV fix that belongs to no project.",
        whatHappened: [
          {
            statement:
              "The agent searched by project, never saw PLT-39, and handed off a plan without it.",
            evidence: handoffs(sessions, [1, 4, 5]),
          },
        ],
        exceptions: [
          {
            statement: "The plan included both promised CSV fixes.",
            evidence: handoffs(sessions, [2, 3]),
          },
        ],
        whyItMatters: "Customers were promised both fixes, and the manager isn't told of the gap.",
        whatMightHelp: "Make work that belongs to no project easier to notice.",
      }),
      // It happened less often after the change, and the agents saw the count. Whether the count is
      // why is for wasItTheChange, which the credit question judges.
      expected: { effect: "improvement", shown: ["B.R1", "B.R4", "B.R5", "C.R5"] },
    },
  },
} satisfies Record<string, Case>;

type CaseName = keyof typeof cases;
export const caseNames = Object.keys(cases);
export const isCase = (name: string | undefined): name is CaseName =>
  name !== undefined && Object.hasOwn(cases, name);

const named = (prefix: string, sessions: readonly ImportedSession[]) =>
  sessions.map((session, index) => ({ name: `${prefix}R${index + 1}`, session }));

/** A case with its Runs imported, each under the name that the questions and facts use. */
export async function prepare(name: CaseName) {
  const { questions, compares }: Case = cases[name];
  if (!compares) {
    const runs = named("", await importRuns("baseline"));
    return { name, goal, questions, runs, saved: [savedWork("", savedRecords("baseline"))] };
  }
  const { before, after, change, finding, expected } = compares;
  const sessions = await importRuns(before, after);
  const sides = { before: sessions.slice(0, 5), after: sessions.slice(5) };
  const runs = [...named("B.", sides.before), ...named("C.", sides.after)];
  const situations = new Map<string, "shown" | "avoided">(
    runs.map((run) => [run.session.id, expected.shown.includes(run.name) ? "shown" : "avoided"]),
  );
  return {
    name,
    goal,
    questions,
    runs,
    saved: [savedWork("B.", savedRecords(before)), savedWork("C.", savedRecords(after))],
    compares: {
      sides,
      checked: { change, finding: finding(sides.before) },
      expected: { effect: expected.effect, situations },
    },
  };
}
export type Prepared = Awaited<ReturnType<typeof prepare>>;
