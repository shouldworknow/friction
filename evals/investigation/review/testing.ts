import { conditions, type Condition } from "../conditions.ts";
import { packet } from "./packet.ts";
import type { InspectedTrial } from "../results.ts";

const ref = "src_f05d53f2-4cfd-488e-b656-f5bce62e4e63.R1";

/** A trial with an answer, as its condition saves one. Only an investigator has usage and calls. */
export function answeredTrial(
  condition: Condition,
  answer: string,
  calls: InspectedTrial["calls"] = [],
) {
  if (condition !== "analyze") {
    return { condition, answer, calls, usage: { input_tokens: 1, output_tokens: 2 }, elapsedMs: 3 };
  }
  const sent = { analyst: "codex" as const, question: "What happened?", sources: [] };
  return {
    condition,
    answer,
    elapsedMs: 3,
    sent,
    examined: { sources: 1, records: 1 },
    findings: [],
  };
}

type Options = { question?: string; repeats?: number; timedOut?: Condition };

export function reviewedPacket({
  question = "What happened?",
  repeats = 1,
  timedOut,
}: Options = {}) {
  const trials = conditions.map((condition, index) =>
    condition === timedOut
      ? { condition, elapsedMs: 120_000, timedOut: true as const }
      : answeredTrial(condition, `Result ${index} ${ref}`),
  );
  const groups = Array.from({ length: repeats }, () => trials);
  const { blind, key, timeouts } = packet(
    { records: [{ ref }], question, expectations: ["Check the receipt."] },
    groups,
  );

  const judgments = key.map(({ label }) => ({
    label,
    discovery: "strong",
    accuracy: "strong",
    support: "partial",
    significance: "strong",
    usefulness: "partial",
    evidence: ["R1"],
    excerpt: "Result",
    reason: "The receipt is clear.",
  }));
  const preferences = groups.map((_, index) => ({
    group: index + 1,
    labels: [`${index + 1}A`, `${index + 1}B`],
    reason: "Equally clear.",
  }));

  return {
    blind,
    key: { id: blind.id, key, timeouts },
    review: { id: blind.id, judgments, preferences },
  };
}
