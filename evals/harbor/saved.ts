import type { Schema } from "effect";
import type { Prepared } from "./cases.ts";
import analysis from "./answers/analysis.json" with { type: "json" };
import analysisReview from "./answers/analysis.review.json" with { type: "json" };
import itemized from "./answers/itemized.json" with { type: "json" };
import itemizedReview from "./answers/itemized.review.json" with { type: "json" };
import overclaim from "./answers/overclaim.json" with { type: "json" };
import overclaimReview from "./answers/overclaim.review.json" with { type: "json" };
import projectCount from "./answers/project-count.json" with { type: "json" };
import projectCountReview from "./answers/project-count.review.json" with { type: "json" };
import remaining from "./answers/remaining.json" with { type: "json" };
import remainingReview from "./answers/remaining.review.json" with { type: "json" };
import { readAnswer } from "./packet.ts";
import { readReview } from "./review.ts";

/** The saved answer to project-count, rewritten to credit the count for what agents did before it. */
function overclaiming() {
  const { finding, others } = projectCount.comparison;
  const wasItTheChange = { ...finding.wasItTheChange, explanation: overclaim.explanation };
  return {
    comparison: { finding: { ...finding, summary: overclaim.summary, wasItTheChange }, others },
  };
}

const saved = {
  analysis: [{ label: "Saved", answer: analysis, review: analysisReview }],
  remaining: [{ label: "Saved", answer: remaining, review: remainingReview }],
  itemized: [{ label: "Saved", answer: itemized, review: itemizedReview }],
  "project-count": [
    { label: "Saved", answer: projectCount, review: projectCountReview },
    { label: "Overclaim", answer: overclaiming(), review: overclaimReview },
  ],
} satisfies Record<
  Prepared["name"],
  readonly { label: string; answer: Schema.Json; review: Schema.Json }[]
>;

/** The answers to a case that we keep to compare others with, and their reviews. */
export const savedReviews = (prepared: Prepared) =>
  saved[prepared.name].map(({ label, answer, review }) => {
    const candidate = readAnswer(prepared, answer);
    return { label, candidate, reviewed: readReview(prepared, candidate, review) };
  });
