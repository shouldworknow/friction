import type { Agent, Moment } from "../../contract.ts";

export const agents: Record<Agent, string> = { claude: "Claude Code", codex: "Codex" };

/** A session is known by its first request. One that began without any has none. */
export const sourceName = ({ title }: { title: string | null }) =>
  title ?? "Session without a request";

const digits = new Intl.NumberFormat("en-GB");

export const figure = (n: number) => digits.format(n);

export const count = (n: number, one: string) => `${figure(n)} ${n === 1 ? one : `${one}s`}`;

type Call = Extract<Moment, { kind: "call" }>;

export const isFailed = (moment: Moment) => moment.kind === "call" && moment.failed;

export function outcome(moments: readonly Moment[]) {
  const calls = moments.filter((moment): moment is Call => moment.kind === "call");
  const failed = calls.filter(isFailed).length;
  if (!calls.length) return { failed, words: "No calls" };
  const words = failed
    ? `${figure(failed)} of ${count(calls.length, "call")} failed`
    : `${count(calls.length, "call")}, none failed`;
  return { failed, words };
}

/** How long after its request something happened, such as +1:05. */
export function since(request: string | null, at: string | null) {
  if (request === null || at === null) return undefined;
  const seconds = Math.max(0, Math.round((Date.parse(at) - Date.parse(request)) / 1000));
  return `+${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
