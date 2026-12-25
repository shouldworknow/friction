import { Match } from "effect";
import { messageContent } from "../session/content.ts";
import type { Action, Feedback, SessionTurn } from "../session/turn.ts";
import type { SessionEvent } from "./events.ts";

type Turn = SessionTurn & {
  response?: string;
  openCalls: Set<string>;
  // Feedback the agent hasn't seen yet, because its response is still arriving.
  unseen: Feedback[];
};
type EventOf<Type extends SessionEvent["type"]> = Extract<SessionEvent, { type: Type }>;

type Conversation = {
  turns: Turn[];
  current?: Turn | undefined;
  prompt?: string | undefined;
  calls: Map<string, { turn: Turn; action: Action }>;
};

export function startConversation(): Conversation {
  return { turns: [], calls: new Map() };
}

/**
 * Claude Code writes entries in order and never says when a turn starts or ends. A turn starts
 * with a prompt, or when the agent works again after its answer. Turns that the developer later
 * rewound stay, because their Actions did happen.
 */
export function advance(conversation: Conversation, event: SessionEvent) {
  Match.value(event).pipe(
    Match.discriminatorsExhaustive("type")({
      requested: (request) => recordRequest(conversation, request),
      prompted: ({ prompt }) => followPrompt(conversation, prompt),
      replied: (reply) => recordReply(conversation, reply),
      called: (call) => recordCall(conversation, call),
      worked: (work) => {
        respondingTurn(conversation, work);
      },
      returned: (result) => recordFeedback(conversation, result),
      interrupted: () => {
        if (conversation.current?.state === "active") conversation.current.state = "interrupted";
      },
    }),
  );
}

export function finishedTurns({ turns }: Conversation): SessionTurn[] {
  return turns.map((turn) => {
    showFeedback(turn);
    const unanswered = turn.state === "complete" && turn.openCalls.size > 0;
    return unanswered ? { ...turn, state: "interrupted" } : turn;
  });
}

function startTurn(conversation: Conversation, line: number) {
  const turn: Turn = {
    number: conversation.turns.length + 1,
    line,
    state: "active",
    records: [],
    openCalls: new Set(),
    unseen: [],
  };
  conversation.turns.push(turn);
  conversation.current = turn;
  return turn;
}

function followPrompt(conversation: Conversation, prompt: string | undefined) {
  if (prompt === undefined || prompt !== conversation.prompt) conversation.current = undefined;
  conversation.prompt = prompt;
}

function recordRequest(conversation: Conversation, event: EventOf<"requested">) {
  if (!event.queued) followPrompt(conversation, event.prompt);
  const { current } = conversation;
  const turn = current?.state === "active" ? current : startTurn(conversation, event.at.line);

  showFeedback(turn);
  turn.records.push({
    ...event.at,
    turn: turn.number,
    kind: "request",
    ...messageContent(event.text),
  });
}

// An answer can have several blocks, which arrive as separate entries.
function continues(turn: Turn, response: string) {
  return turn.state === "active" || (turn.state === "complete" && turn.response === response);
}

function respondingTurn(conversation: Conversation, { at, response }: EventOf<"worked">) {
  const { current } = conversation;
  const turn = current && continues(current, response) ? current : startTurn(conversation, at.line);

  if (turn.response !== response) showFeedback(turn);
  turn.response = response;
  return turn;
}

function recordReply(conversation: Conversation, event: EventOf<"replied">) {
  const turn = respondingTurn(conversation, { ...event, type: "worked" });
  turn.records.push({
    ...event.at,
    turn: turn.number,
    kind: "agent",
    phase: event.final ? "final" : "intermediate",
    ...messageContent(event.text),
  });
  if (event.final) turn.state = "complete";
}

function recordCall(conversation: Conversation, event: EventOf<"called">) {
  const turn = respondingTurn(conversation, { ...event, type: "worked" });
  const action: Action = { ...event.at, turn: turn.number, kind: "action", ...event.action };
  turn.records.push(action);
  turn.openCalls.add(event.id);
  conversation.calls.set(event.id, { turn, action });
}

function recordFeedback({ calls }: Conversation, { at, id, feedback }: EventOf<"returned">) {
  const call = calls.get(id);
  if (!call?.turn.openCalls.delete(id)) return;
  const { turn, action } = call;
  turn.unseen.push({ ...at, turn: turn.number, kind: "feedback", action, ...feedback() });
}

// Claude Code can save a result while the agent is still choosing other calls in the same
// response. The agent sees it only after that response, so don't let it look like a cause.
function showFeedback(turn: Turn) {
  turn.records.push(...turn.unseen.splice(0));
}
