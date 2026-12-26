import { homeVariable } from "@friction/agent-home";
import { SourceType } from "@friction/sources/core";
import { choose, required } from "./usage.ts";

/** The coding agent named after a command such as `import` or `setup`. */
export function chooseAgent(command: string, given: string | undefined) {
  return choose("agent", required(command, given, "codex or claude"), SourceType.literals);
}

export function unresolvedHome(agent: SourceType) {
  return `Cannot resolve ${homeVariable(agent)}. Check the directory and permissions.`;
}
