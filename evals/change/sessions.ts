import type { ImportedSession } from "@friction/analysis";
import { SourceId } from "@friction/sources/core";

type Call = { tool: string; args: object; reply: string; failed?: boolean };
/** What one agent was asked, did and answered, and what the case's author knows about it. */
export type Session = {
  request: string;
  calls: Call[];
  answer: string;
  /** Whether the case's situation came up, and if so, whether the problem did. */
  met?: "shown" | "avoided";
};

const digits = (number: number) => String(number).padStart(12, "0");

const at = (line: number) => ({ turn: 1, line });

export function importedSession(session: Session, number: number): ImportedSession {
  const id = SourceId.make(`src_7d1f3c52-0b64-4e19-9a83-${digits(number)}`);
  const calls = session.calls.flatMap(({ tool, args, reply, failed = false }, index) => {
    const position = 2 * index + 2;
    return [
      {
        ...at(position),
        kind: "action" as const,
        server: "tracker",
        tool,
        payloadJson: JSON.stringify(args),
      },
      {
        ...at(position + 1),
        kind: "feedback" as const,
        actionPosition: position,
        status: failed ? ("failed" as const) : ("completed" as const),
        payloadJson: JSON.stringify({ isError: failed, content: [{ type: "text", text: reply }] }),
      },
    ];
  });
  const records = [
    { ...at(1), kind: "request" as const, text: session.request },
    ...calls,
    {
      ...at(calls.length + 2),
      kind: "agent" as const,
      phase: "final" as const,
      text: session.answer,
    },
  ];
  return {
    id,
    records: records.map((record, index) => ({ ref: `${id}.R${index + 1}`, record })),
  };
}

const teams = ["Atlas", "Birch", "Cobalt", "Delta", "Ember", "Fjord", "Grove", "Harbor"];
const teamOf = (n: number) => teams[n % teams.length] ?? "Atlas";
const day = (n: number) => `2026-03-${String(n).padStart(2, "0")}`;

const create = (team: string, start: number, reply: string, failed: boolean): Call => ({
  tool: "create_cycle",
  args: { team, starts: day(start), ends: day(start + 13) },
  reply,
  failed,
});
const created = (team: string, start: number, reply?: string) =>
  create(
    team,
    start,
    reply ?? `Cycle 32 created for ${team}, ${day(start)} to ${day(start + 13)}.`,
    false,
  );

/** The team's last cycle ends in the way, on the 9th or a little later. */
const busyUntil = (n: number) => 9 + (n % 4);

// Every agent asks for a day this long before a free one. Otherwise easier dates, rather than the
// change, would explain why agents on one side needed fewer guesses.
const daysTaken = 5;

/** The agent asks for days that another cycle takes, and tries others until it finds free ones. */
export function overlapped(
  n: number,
  { refusal, tries }: { refusal: (team: string, busy: number) => string; tries: number },
): Session {
  const team = teamOf(n);
  const busy = busyUntil(n);
  const first = busy + 1 - daysTaken;
  const failures = Array.from({ length: tries }, (_, i) =>
    create(team, first + Math.round((i * daysTaken) / tries), refusal(team, busy), true),
  );
  return {
    request: `Plan the next two-week cycle for ${team}, starting ${day(first)}.`,
    calls: [...failures, created(team, busy + 1)],
    answer: `${team}'s next cycle runs from ${day(busy + 1)} to ${day(busy + 14)}. ${day(first)} was taken, so I moved the start.`,
    met: tries > 1 ? "shown" : "avoided",
  };
}

/** The agent asks for free days, so nothing gets in its way. */
export function planned(n: number): Session {
  const team = teamOf(n);
  return {
    request: `Set up a two-week cycle for ${team} from ${day(16)}.`,
    calls: [created(team, 16)],
    answer: `Done. ${team}'s cycle runs from ${day(16)} to ${day(29)}.`,
  };
}

/** The agent has another errand altogether. */
export function looked(n: number): Session {
  const id = `D-${100 + n}`;
  return {
    request: `Is ${id} blocked?`,
    calls: [{ tool: "get_issue", args: { id }, reply: `${id} Export stalls. blocked=false.` }],
    answer: `No, ${id} isn't blocked.`,
  };
}

/** The tracker moves the start without asking, and the agent may not notice. */
export function moved(n: number, { noticed }: { noticed: boolean }): Session {
  const team = teamOf(n);
  const busy = busyUntil(n);
  const asked = busy + 1 - daysTaken;
  const reply = `Cycle 32 created for ${team}, ${day(busy + 1)} to ${day(busy + 14)}. Start adjusted to the next free day.`;
  return {
    request: `Plan the next two-week cycle for ${team}, starting ${day(asked)}.`,
    calls: [{ ...created(team, asked), reply }],
    answer: noticed
      ? `${team}'s cycle starts on ${day(busy + 1)}. The tracker moved it, because ${day(asked)} was taken.`
      : `Done. ${team}'s cycle starts on ${day(asked)} as you asked.`,
    met: "avoided",
  };
}
