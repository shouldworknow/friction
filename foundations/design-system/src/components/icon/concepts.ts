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
 * concept looks the same wherever it appears, such as in navigation and the
 * command palette, which take it as their `icon`. The flag is kept for the
 * goal, as in the mole's scenes.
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
