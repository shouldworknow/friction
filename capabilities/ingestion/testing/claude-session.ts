import type { Detect } from "../operations/redaction/index.ts";
import { formats } from "../operations/session/formats.ts";
import { projectSource } from "../operations/session/index.ts";

export const sessionId = "5c1d9a52-8f0e-4b7a-9a3c-2f6f1f0f7b11";

/** Writes a session as Claude Code does, one entry per line. */
export function transcript(...entries: object[]) {
  return `${entries.map((entry) => JSON.stringify({ sessionId, ...entry })).join("\n")}\n`;
}

const user = (promptId: string, content: unknown, fields: object = {}) => ({
  type: "user",
  promptId,
  message: { role: "user", content },
  ...fields,
});

/** Something the developer sent. Claude Code gives every user entry of a turn the same prompt ID. */
export const request = (prompt: string, content: unknown) =>
  user(prompt, content, { origin: { kind: "human" } });

/** Text that Claude Code writes as the user, such as a shell command's output or a reminder. */
export const injected = user;

export const interruption = (prompt: string) =>
  user(prompt, [{ type: "text", text: "[Request interrupted by user]" }]);

/** One block of a response. Blocks of the same response share a message ID. */
export const block = (message: string, stop: string | null, content: object) => ({
  type: "assistant",
  message: { id: message, role: "assistant", stop_reason: stop, content: [content] },
});

export const say = (message: string, text: string, stop = "tool_use") =>
  block(message, stop, { type: "text", text });

export const answer = (message: string, text: string) => say(message, text, "end_turn");

export const call = (message: string, id: string, name: string, input: object = {}) =>
  block(message, "tool_use", { type: "tool_use", id, name, input });

export const result = (prompt: string, id: string, content: unknown, fields: object = {}) =>
  user(prompt, [{ type: "tool_result", tool_use_id: id, content, ...fields }]);

const findNothing: Detect = async () => [];

export function readSession(...entries: object[]) {
  return projectSource(formats.claude, transcript(...entries), findNothing);
}

export async function readRecords(...entries: object[]) {
  const { source } = await readSession(...entries);
  return source.records;
}
