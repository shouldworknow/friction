import { hash } from "node:crypto";
import { Schema } from "effect";

const Call = Schema.Struct({
  tool: Schema.String,
  arguments: Schema.Json,
  result: Schema.String,
  requestedAt: Schema.String,
  respondedAt: Schema.String,
});
const isCall = Schema.is(Call);

const Action = { id: Schema.String, name: Schema.String, params: Schema.Json };
// Archived Runs saved the text of a turn apart from its Actions.
const isArchivedTurn = Schema.is(
  Schema.Struct({ text: Schema.String, actions: Schema.Array(Schema.Struct(Action)) }),
);
const isTurn = Schema.is(
  Schema.Struct({
    parts: Schema.Array(
      Schema.Union([
        Schema.Struct({ type: Schema.Literal("text"), text: Schema.String }),
        Schema.Struct({ type: Schema.Literal("tool-call"), ...Action }),
      ]),
    ),
  }),
);
const Responded = Schema.Struct({ ...Action, response: Schema.JsonObject });
const Blocked = Schema.Struct({ ...Action, intervention: Schema.String });
const Step = Schema.Union([Responded, Blocked]);
const isStep = Schema.is(Step);

type Chosen = { id: string; name: string; params: Schema.Json };
type Item = Readonly<Record<string, Schema.Json>>;
type Times = { started_at_ms?: number; completed_at_ms?: number };
type Event = Readonly<Record<string, unknown>> & { type: string };

const text = (value: string) => [{ type: "text", text: value }];
const completed = (item: Item, times: Times = {}): Event => ({
  type: "item_completed",
  ...times,
  item,
});
const requested = (value: string, times?: Times) =>
  completed({ type: "UserMessage", content: text(value) }, times);
const said = (value: string) =>
  completed({ type: "AgentMessage", phase: "commentary", content: text(value) });
const answered = (answer: string): Event => ({ type: "task_complete", last_agent_message: answer });

const isObject = Schema.is(Schema.JsonObject);

function called(tool: string, input: Schema.Json, id: string) {
  // An Actor can send something other than an object, which Codex has no way to record.
  const args = isObject(input) ? input : null;
  return { type: "McpToolCall", id, server: "harbor", tool, arguments: args };
}

/** The Runs collected through a coding agent, which share their results and know their times. */
function timedCall(id: string, call: typeof Call.Type, records: Schema.JsonObject) {
  const item = {
    ...called(call.tool, call.arguments, id),
    status: "completed",
    result: { content: text(JSON.stringify(records[call.result])) },
  };
  return completed(item, {
    started_at_ms: Date.parse(call.requestedAt),
    completed_at_ms: Date.parse(call.respondedAt),
  });
}

// An Actor sees no result of the calls it makes in one turn until it has made them all.
const started = ({ id, name, params }: Chosen): Event => ({
  type: "item_started",
  item: called(name, params, id),
});

const spoken = (message: string) => (message.trim() ? [said(message)] : []);

/** The events of a turn that made calls. The last turn makes none, and ends the session's turn. */
function turnEvents(record: Schema.Json) {
  if (isArchivedTurn(record))
    return record.actions.length > 0
      ? [...spoken(record.text), ...record.actions.map(started)]
      : [];
  if (!isTurn(record)) return undefined;
  if (record.parts.every(({ type }) => type === "text")) return [];
  return record.parts.flatMap((part) =>
    part.type === "text" ? spoken(part.text) : [started(part)],
  );
}

function stepEnded(step: typeof Step.Type) {
  const item = called(step.name, step.params, step.id);
  return completed(
    "response" in step
      ? { ...item, status: "completed", result: step.response }
      : { ...item, status: "failed", error: { message: step.intervention } },
  );
}

function eventsOf(id: string, record: Schema.Json, records: Schema.JsonObject): Event[] {
  if (typeof record === "string") return /\.(?:OPEN|MESSAGE\d+)$/.test(id) ? [said(record)] : [];
  if (isCall(record)) return [timedCall(id, record, records)];
  const events = isStep(record) ? [stepEnded(record)] : turnEvents(record);
  // A session that silently lacks a call or a message would mislead whoever studies it.
  if (!events && /\.(?:TURN|STEP|L)[\d-]+$/.test(id)) throw new Error(`Cannot read ${id}`);
  return events ?? [];
}

// A Run's Records are in the order they were saved.
const workOf = (run: string, records: Schema.JsonObject) =>
  Object.entries(records)
    .filter(([id]) => id.startsWith(run))
    .flatMap(([id, record]) => eventsOf(id, record, records));

const inTurn = (turn: string, events: readonly Event[]) =>
  events.map(({ type, ...fields }) => ({
    type: "event_msg",
    payload: { type, turn_id: turn, ...fields },
  }));

// Importing a Run again extends its Source, and another Run never does.
function sessionId(events: readonly object[], run: string) {
  const digest = hash("sha256", run + JSON.stringify(events));
  const group = (start: number, end: number) => digest.slice(start, end);
  return `${group(0, 8)}-${group(8, 12)}-8${group(13, 16)}-8${group(17, 20)}-${group(20, 32)}`;
}

const readRun = Schema.decodeUnknownSync(
  Schema.Struct({ PLAN: Schema.String, REF: Schema.String }),
);
const readRequests = Schema.decodeUnknownSync(
  Schema.Struct({ TASK: Schema.String, FOLLOWUP: Schema.String }),
);

/** When the Run started, which the archived ones don't say. */
function startOf(run: string, records: Schema.JsonObject): Times {
  const startedAt = records[`${run}STARTED_AT`];
  return typeof startedAt === "string" ? { completed_at_ms: Date.parse(startedAt) } : {};
}

/**
 * One finished Run as the transcript of a Codex session, which Friction can import. It holds what
 * the Actor was asked, did and answered. What Harbor saved stays out, as it would with a developer's
 * own sessions.
 */
export function runTranscript(records: Schema.JsonObject, number: number) {
  const run = `R${number}.`;
  const { TASK: task, FOLLOWUP: followup } = readRequests(records);
  const { PLAN: plan, REF: reflection } = readRun({
    PLAN: records[`${run}PLAN`],
    REF: records[`${run}REF`],
  });
  const events = [
    ...inTurn("plan", [
      requested(task, startOf(run, records)),
      ...workOf(run, records),
      answered(plan),
    ]),
    ...inTurn("reflection", [requested(followup), answered(reflection)]),
  ];
  const header = { type: "session_meta", payload: { id: sessionId(events, run) } };
  return [header, ...events].map((event) => JSON.stringify(event)).join("\n");
}
