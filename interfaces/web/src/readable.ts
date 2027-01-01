import { notFound } from "@tanstack/react-router";
import type { Problem } from "../contract.ts";

type Answer<Read> = Read | Problem | null | undefined;

/** Why the server couldn't read what was asked for, if it said so. */
export const problemIn = (answer: object | null | undefined) =>
  answer && "problem" in answer && typeof answer.problem === "string" ? answer.problem : undefined;

/** What was read, or nothing when the server answered with why it can't be. */
export const readable = <Read extends object>(answer: Answer<Read>) =>
  answer && "problem" in answer ? undefined : answer;

/** What a page shows, if its address leads somewhere. The page says why if it can't be read. */
export function found<Read extends object>(answer: Answer<Read>): Read | undefined {
  if (!answer) notFound({ throw: true });
  return readable(answer) ?? undefined;
}
