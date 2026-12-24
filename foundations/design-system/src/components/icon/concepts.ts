import {
  CirclePlay,
  FlaskConical,
  GitPullRequest,
  Lightbulb,
  ListChecks,
  Scale,
  SquareMousePointer,
} from "lucide-react";

// The flag is left out, since it stands for the goal.
export const conceptIcons = {
  Finding: Lightbulb,
  Experience: SquareMousePointer,
  Investigation: FlaskConical,
  Change: GitPullRequest,
  Scenario: ListChecks,
  Run: CirclePlay,
  Comparison: Scale,
} as const;
