import type { AnalysisInput } from "@friction/analysis";
import { goal } from "../scenarios/cycle-planning.ts";

export function liveInvestigation({
  records,
  count,
}: {
  records: AnalysisInput["records"];
  count: 1 | 5;
}) {
  return {
    goal,
    runCount: count,
    brief:
      count === 1
        ? "Analyze one fresh Run for the developer of Harbor."
        : "Analyze five independent Runs of one Scenario for the developer of Harbor.",
    recordGuide:
      "TASK is the planning request. Rn identifies a Run. INTERFACE describes the available tools and server instructions. TURN parts preserve the order of text and proposed Actions. Match calls to STEP entries by ID. A blocked STEP is Friction’s intervention. Other completed STEPs include the MCP response and the Feedback returned to the actor. PLAN is the handoff. REF answers FOLLOWUP afterward. BEFORE and AFTER are independent snapshots hidden from the actor. STATUS describes execution, not planning success.",
    records,
  };
}
