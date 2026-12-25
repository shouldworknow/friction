/** The coding agents that can run the analyst's loop, by the name a developer chooses them with. */
export const analystProducts = { codex: "Codex CLI", claude: "Claude Code" } as const;
export type AnalystName = keyof typeof analystProducts;

/**
 * The oldest Codex CLI that hid files from a session when tried. The ones before it that were
 * tried refuse to start. Friction refuses them first, so the developer learns what to do.
 */
export const oldestCodex = "0.133.0";

/** An Analysis takes two sessions of the analyst, a draft and a check. Each is stopped after this long. */
export const sessionMinutes = 6;
