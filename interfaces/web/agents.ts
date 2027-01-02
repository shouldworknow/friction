import type { SourceType } from "./contract.ts";

/** What each coding agent is called, on a page and in what the server says to a person. */
export const agents: Record<SourceType, string> = { claude: "Claude Code", codex: "Codex" };
