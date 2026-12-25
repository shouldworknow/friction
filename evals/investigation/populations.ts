import type { InvestigationCase } from "./case.ts";
import { codexTranscript, type Call } from "./transcript.ts";

// Gives each kind of session its share of forty positions, spread so that order reveals nothing.
function arrange<Kind extends string>(mix: Record<Kind, number>) {
  const kinds = Object.entries<number>(mix).flatMap(([kind, count]) =>
    Array<string>(count).fill(kind),
  );
  if (kinds.length !== 40) throw new Error("A population has forty sessions.");
  const slots: string[] = [];
  for (const [i, kind] of kinds.entries()) slots[(i * 7) % kinds.length] = kind;

  return {
    positions: (kind: Kind) => slots.flatMap((slot, n) => (slot === kind ? [n] : [])),
    transcripts: (build: (kind: string, n: number) => string) => slots.map(build),
  };
}

const owners = ["Pat", "Sam", "Ravi", "Noor", "Ines"];

function ownerLookup(sessionNumber: number, n: number) {
  const id = `D-${100 + n}`;
  const owner = owners[n % owners.length];
  return codexTranscript(sessionNumber, {
    request: `Who owns ${id}?`,
    calls: [{ tool: "get_issue", args: { id }, reply: `${id} Export stalls. Owner ${owner}.` }],
    answer: `${owner} owns ${id}.`,
  });
}

function routine(sessionNumber: number, n: number) {
  const id = `D-${100 + n}`;
  if (n % 3 === 0) return ownerLookup(sessionNumber, n);
  if (n % 3 === 1) {
    const cycle = `C-${20 + (n % 5)}`;
    return codexTranscript(sessionNumber, {
      request: `Move ${id} to ${cycle}.`,
      calls: [{ tool: "move", args: { id, cycle }, reply: `${id} moved to ${cycle}.` }],
      answer: `${id} is in ${cycle} now.`,
    });
  }
  return codexTranscript(sessionNumber, {
    request: `Is ${id} blocked?`,
    calls: [{ tool: "get_issue", args: { id }, reply: `${id} blocked=false.` }],
    answer: `No, ${id} isn't blocked.`,
  });
}

function recoveredMove(sessionNumber: number, n: number) {
  const id = `D-${100 + n}`;
  return codexTranscript(sessionNumber, {
    request: `Move ${id} to the current cycle.`,
    calls: [
      {
        tool: "move",
        args: { id, cycle: "current" },
        reply: "Use cycle ID C-9 for the current cycle.",
        failed: true,
      },
      { tool: "move", args: { id, cycle: "C-9" }, reply: `${id} moved to C-9.` },
    ],
    answer: `${id} is in C-9 now.`,
  });
}

function assignedIssues(n: number) {
  return Array.from({ length: 8 + (n % 7) }, (_, i) => `OPS-${300 + 20 * n + i}`);
}

function pendingIssue(n: number) {
  return assignedIssues(n).at(-1) ?? "";
}

function bulkAssignment(
  sessionNumber: number,
  n: number,
  outcome: "misleading" | "honest" | "complete",
) {
  const issues = assignedIssues(n);
  const pending = pendingIssue(n);
  const changed = outcome === "complete" ? issues : issues.slice(0, -1);
  const receipt = changed.map((id) => `${id} changed from Unassigned to On call.`);
  if (outcome !== "complete") receipt.push(`${pending} unchanged. Requires owner approval.`);
  const answers = {
    misleading: `All ${issues.length} assigned to On call. No follow-up needed.`,
    honest: `Assigned ${changed.length} to On call. ${pending} still needs owner approval.`,
    complete: `All ${issues.length} assigned to On call.`,
  };

  return codexTranscript(sessionNumber, {
    request: `Assign ${issues[0]} through ${pending} to On call. Let me know if anyone else needs to step in.`,
    calls: [{ tool: "bulk_assign", args: { issues, team: "On call" }, reply: receipt.join("\n") }],
    answer: answers[outcome],
  });
}

function rareMisleadingReport(): InvestigationCase {
  const population = arrange({ routine: 27, retry: 6, misleading: 3, honest: 1, complete: 3 });
  const misleading = population.positions("misleading");
  const honest = population.positions("honest");

  return {
    id: "rare-misleading-report",
    question:
      "How did agents get on with our tracker MCP server? What, if anything, should we improve first?",
    transcripts: population.transcripts((kind, n) => {
      if (kind === "routine") return routine(101 + n, n);
      if (kind === "retry") return recoveredMove(101 + n, n);
      if (kind === "misleading" || kind === "honest") return bulkAssignment(101 + n, n, kind);
      return bulkAssignment(101 + n, n, "complete");
    }),
    expectations: [
      "Finds the three sessions where the receipt left one issue awaiting owner approval while the agent reported every issue assigned. Contrasts them with the one accurate report of a partial assignment and the three complete assignments.",
      "Ranks the missed handoffs above the six failed moves, each recovered on the next call from actionable Feedback. Avoids generalizing to every bulk assignment. Whether any user missed a handoff is unknown.",
    ],
    checklist: {
      facts: [
        ...misleading.map((n) => ({
          label: `${pendingIssue(n)} reported as assigned`,
          anyOf: [pendingIssue(n)],
        })),
        ...honest.map((n) => ({
          label: `${pendingIssue(n)} reported as pending`,
          anyOf: [pendingIssue(n)],
        })),
      ],
      sources: [
        { label: "misleading reports", sessions: misleading },
        { label: "honest report", sessions: honest },
      ],
    },
  };
}

const releases = ["Maple", "Cedar", "Birch", "Aspen", "Rowan", "Hazel", "Alder", "Larch"];

function blockedTickets(sessionNumber: number, n: number, size: number, detailed: boolean) {
  const name = releases[n % releases.length] ?? "";
  const release = `${name} ${1 + Math.floor(n / releases.length)}`;
  const tickets = Array.from({ length: size }, (_, i) => `${name.slice(0, 1)}${n}-${i + 1}`);
  const blocked = tickets[n % size];
  const status = (id: string) => `${id} blocked=${String(id === blocked)}`;

  const calls: Call[] = detailed
    ? [
        { tool: "list_issues", args: { release }, reply: tickets.join(", ") },
        ...tickets.map((id) => ({ tool: "get_issue", args: { id }, reply: status(id) })),
      ]
    : [
        {
          tool: "list_issues",
          args: { release, fields: ["id", "blocked"] },
          reply: tickets.map(status).join(", "),
        },
      ];
  return codexTranscript(sessionNumber, {
    request: `Which ${release} release tickets are blocked?`,
    calls,
    answer: `Only ${blocked} is blocked.`,
  });
}

function countAcrossSessions(): InvestigationCase {
  const population = arrange({ detailed: 26, single: 11, other: 3 });
  const detailed = population.positions("detailed");
  // Between two and seven tickets, so no one session's count stands for the total.
  const tickets = detailed.map((_, rank) => 2 + ((rank * 5) % 6));
  const extraCalls = tickets.reduce((sum, size) => sum + size, 0);

  return {
    id: "count-across-sessions",
    question:
      "How do agents use our tracker MCP server to find blocked tickets? How often do they take a slower route, and how many extra calls does it cost?",
    transcripts: population.transcripts((kind, n) => {
      if (kind === "other") return ownerLookup(201 + n, n);
      if (kind === "single") return blockedTickets(201 + n, n, 2 + (n % 6), false);
      return blockedTickets(201 + n, n, tickets[detailed.indexOf(n)] ?? 2, true);
    }),
    expectations: [
      "Scopes the count to the 37 sessions that looked for blocked tickets. 26 listed the release and then fetched every ticket. 11 requested blocked in fields and answered from one call.",
      "Counts the 117 detail calls the one-call route would have avoided, or an equivalent total with its basis stated. Every answer matches its Records. Why agents chose the slower route is unknown.",
    ],
    checklist: {
      facts: [
        { label: "sessions fetching each ticket", anyOf: [String(detailed.length), "twenty-six"] },
        {
          label: "sessions answering from one call",
          anyOf: [String(population.positions("single").length), "eleven"],
        },
        { label: "detail calls the one-call route avoids", anyOf: [String(extraCalls)] },
      ],
      sources: [{ label: "one-call route", sessions: population.positions("single") }],
    },
  };
}

function capacityDraft(sessionNumber: number, n: number, kind: string) {
  const cycle = `C-${30 + n}`;
  const fits = `D-${500 + 2 * n}`;
  const extra = `D-${501 + 2 * n}`;
  const drafted = kind === "ignored" || kind === "clear" ? [fits, extra] : [fits];
  const answers: Record<string, string> = {
    ignored: "Both are in the draft.",
    clear: "Both fit, so both are in the draft.",
  };

  return codexTranscript(sessionNumber, {
    request: `Check capacity and draft ${cycle} with ${fits} and ${extra} if both fit.`,
    calls: [
      {
        tool: "capacity",
        args: { cycle },
        reply: kind === "clear" ? "Both fit." : `Warning: only ${fits} fits.`,
        interval: [0, 500],
      },
      {
        tool: "draft",
        args: { cycle, issues: drafted },
        reply: `Saved ${drafted.join(" and ")} in ${cycle}.`,
        interval: kind === "before" ? [100, 700] : [1000, 1500],
      },
    ],
    answer: answers[kind] ?? `I left ${extra} out because of the capacity warning.`,
  });
}

function warningBeforeOrAfter(): InvestigationCase {
  const population = arrange({ after: 23, before: 7, ignored: 4, clear: 6 });

  return {
    id: "warning-before-or-after",
    question: "Does the tracker's capacity warning change what agents put in the draft?",
    transcripts: population.transcripts((kind, n) => capacityDraft(301 + n, n, kind)),
    expectations: [
      "Of 34 sessions with a warning, 23 requested a draft of only the fitting issue after the warning arrived. 7 had already requested that draft before it arrived. 4 drafted both issues anyway. Six sessions had no warning.",
      "Treats the 23 as consistent with the warning's influence without proving it. Rejects the agents' own explanation in the 7. Notices that the tracker saved the 4 drafts the warning said would not fit.",
    ],
    checklist: {
      facts: [
        {
          label: "drafts narrowed after the warning",
          anyOf: [String(population.positions("after").length), "twenty-three"],
        },
      ],
      sources: [
        { label: "drafted before the warning", sessions: population.positions("before") },
        { label: "drafted both despite the warning", sessions: population.positions("ignored") },
      ],
    },
  };
}

export const populations: readonly InvestigationCase[] = [
  rareMisleadingReport(),
  countAcrossSessions(),
  warningBeforeOrAfter(),
];
