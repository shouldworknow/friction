import { Flag, FileText, GitCompareArrows, Route } from "lucide-react";

/**
 * One icon for each of Friction's concepts that a person navigates to, so a
 * concept looks the same wherever it appears. Components use it, so it lives
 * among them rather than with the patterns that build on them.
 */
export const conceptIcons = {
  Scenario: FileText,
  Run: Route,
  Finding: Flag,
  Comparison: GitCompareArrows,
} as const;

/** One of Friction's concepts that has an icon. */
export type Concept = keyof typeof conceptIcons;
