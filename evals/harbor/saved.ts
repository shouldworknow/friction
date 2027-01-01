import type { Schema } from "effect";
import type { Prepared } from "./cases.ts";
import analysis from "./answers/analysis.json" with { type: "json" };
import analysisReview from "./answers/analysis.review.json" with { type: "json" };
import itemized from "./answers/itemized.json" with { type: "json" };
import itemizedReview from "./answers/itemized.review.json" with { type: "json" };
import overclaim from "./answers/overclaim.json" with { type: "json" };
import overclaimReview from "./answers/overclaim.review.json" with { type: "json" };
import projectCount from "./answers/project-count.json" with { type: "json" };
import projectCountFactsReview from "./answers/project-count.facts-review.json" with { type: "json" };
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
    { label: "Saved, on facts", answer: projectCount, review: projectCountFactsReview },
    { label: "Overclaim, on facts", answer: overclaiming(), review: overclaimReview },
  ],
} satisfies Record<
  Prepared["name"],
  readonly { label: string; answer: Schema.Json; review: Schema.Json }[]
>;

/** A saved answer and its review, or neither when they no longer fit today's sessions and packet. */
function current(prepared: Prepared, answer: unknown, review: unknown) {
  try {
    const candidate = readAnswer(prepared, answer);
    return [{ candidate, reviewed: readReview(prepared, candidate, review) }];
  } catch {
    return [];
  }
}

/**
 * The answers to a case that we keep to compare others with, and their reviews. When the sessions,
 * the questions or the packet changed since, they are only named, so that they don't get in the way
 * of a new review.
 */
export function savedReviews(prepared: Prepared) {
  const all = saved[prepared.name].map(({ label, answer, review }) => ({
    label,
    read: current(prepared, answer, review),
  }));
  return {
    reviews: all.flatMap(({ label, read }) => read.map((each) => ({ label, ...each }))),
    outdated: all.filter(({ read }) => read.length === 0).map(({ label }) => label),
  };
}
