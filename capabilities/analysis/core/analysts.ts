/** The coding agents that can run the analyst's loop, by the name a developer chooses them with. */
export const analystProducts = { codex: "Codex CLI", claude: "Claude Code" } as const;
export type AnalystName = keyof typeof analystProducts;

/**
 * The first Codex CLI checked to hide files from a session. An older one can ignore the request
 * without saying so, and then reads the whole machine.
 */
export const oldestCodex = "0.180.0";

/** An Analysis takes two sessions of the analyst, a draft and a check. Each is stopped after this long. */
export const sessionMinutes = 6;
