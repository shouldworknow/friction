import {
  CirclePlay,
  FlaskConical,
  GitPullRequest,
  Lightbulb,
  ListChecks,
  Scale,
  SquareMousePointer,
} from "lucide-react";

/**
 * One icon for each of Friction's concepts that a person navigates to, so a
 * concept looks the same wherever it appears. Components use it, so it lives
 * among them rather than with the patterns that build on them. The flag is
 * kept for the Goal, as in the mole's scenes.
 */
export const conceptIcons = {
  Finding: Lightbulb,
  Experience: SquareMousePointer,
  Investigation: FlaskConical,
  Change: GitPullRequest,
  Scenario: ListChecks,
  Run: CirclePlay,
  Comparison: Scale,
} as const;

/** One of Friction's concepts that has an icon. */
export type Concept = keyof typeof conceptIcons;
