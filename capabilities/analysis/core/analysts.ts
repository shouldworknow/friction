import * as Schema from "effect/Schema";

/** The coding agents that can run the analyst's loop, by the name a developer chooses them with. */
export const AnalystName = Schema.Literals(["codex", "claude"]);
export type AnalystName = typeof AnalystName.Type;
export const analystProducts = {
  codex: "Codex CLI",
  claude: "Claude Code",
} as const satisfies Record<AnalystName, string>;

/**
 * The oldest Codex CLI that hid files from a session when tried. The ones before it that were
 * tried refuse to start. Friction refuses them first, so the developer learns what to do.
 */
export const oldestCodex = "0.133.0";

/** How an Analysis is made, besides the analyst, the Records and what someone asks. */
export type AnalysisMethod = {
  /** The model that Friction asks the analyst to use. */
  readonly model: string;
  /** Changes with what Friction tells the analyst and the form of the answer. */
  readonly promptVersion: string;
};

/** What the analyst does in each of the two sessions that an Analysis takes, in this order. */
export type AnalysisPhase = "drafting" | "checking";

/** Each session of the analyst is stopped after this long. */
export const sessionMinutes = 6;

/** The longest an Analysis can take, with both of its sessions at their limit. */
export const analysisMinutes = 2 * sessionMinutes;
