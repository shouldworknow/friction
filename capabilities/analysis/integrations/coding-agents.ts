import { runProgram } from "./program.ts";

export { isolatedSession, sandboxedShell } from "./claude-code.ts";

type Options = Parameters<typeof runProgram>[2] & { readonly limitMs: number };

/**
 * Runs a coding agent for something other than an Analysis, such as an evaluation. Once time runs
 * out, it stops the agent and what it started, as it does for an analyst.
 */
export async function runCodingAgent(
  command: string,
  args: readonly string[],
  { limitMs, ...options }: Options,
) {
  const { stop, ended } = runProgram(command, args, options);
  const limit = AbortSignal.timeout(limitMs);
  limit.addEventListener("abort", stop);
  const outcome = await ended;
  const timedOut = limit.aborted;
  // Another program could have its process ID by then.
  limit.removeEventListener("abort", stop);
  return { ...outcome, timedOut };
}
