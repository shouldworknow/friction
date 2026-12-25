import { conditions } from "./conditions.ts";
import { packet } from "./packet.ts";

const ref = "src_f05d53f2-4cfd-488e-b656-f5bce62e4e63.R1";

export function reviewedPacket({ question = "What happened?", repeats = 1 } = {}) {
  const trials = conditions.map((condition, index) => ({
    condition,
    answer: `Result ${index} ${ref}`,
    calls: [],
    usage: { input_tokens: 1, output_tokens: 2 },
    elapsedMs: 3,
  }));
  const groups = Array.from({ length: repeats }, () => trials);
  const { blind, key } = packet(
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
    key: { id: blind.id, key },
    review: { id: blind.id, judgments, preferences },
  };
}
