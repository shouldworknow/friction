import {
  Braces,
  FileText,
  Flag,
  GitCompareArrows,
  Lightbulb,
  Play,
  ScanSearch,
} from "lucide-react";

/** One icon for each of Friction's concepts, so a concept looks the same wherever it appears. */
export const conceptIcons = {
  Investigation: ScanSearch,
  Scenario: FileText,
  Run: Play,
  Record: Braces,
  Finding: Flag,
  Recommendation: Lightbulb,
  Comparison: GitCompareArrows,
} as const;

/** One of Friction's concepts that has an icon. */
export type Concept = keyof typeof conceptIcons;
