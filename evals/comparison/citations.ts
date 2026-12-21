import { readFileSync } from "node:fs";
import { Schema } from "effect";
import { archive } from "./experiments.ts";

const claim = Schema.Struct({ evidence: Schema.NonEmptyArray(Schema.String) });
const readCitations = Schema.decodeUnknownSync(
  Schema.Struct({
    assessment: claim,
    recommendation: Schema.NullOr(claim),
    findings: Schema.Array(Schema.Struct({ claims: Schema.NonEmptyArray(claim) })),
  }),
);

export function reviewCitations(experiment: "itemized" | "project-count", value: unknown) {
  const before = archive(experiment === "itemized" ? "total-only" : "itemized");
  const groups = [
    Object.keys(before).map((id) => "B." + id),
    Object.keys(archive(experiment)).map((id) => "C." + id),
  ];
  const records = new Set(groups.flat());
  const distinct = new Set<string>();

  function review({ evidence }: typeof claim.Type) {
    const cited = new Set(evidence);
    for (const id of cited) {
      if (!records.has(id)) throw new Error("Unknown Evidence reference: " + id);
      distinct.add(id);
    }
    function coverage(pattern: RegExp) {
      return groups
        .map((ids) => {
          const available = ids.filter((id) => pattern.test(id));
          return available.filter((id) => cited.has(id)).length + "/" + available.length;
        })
        .join(" + ");
    }
    return {
      plans: coverage(/\.PLAN$/),
      drafts: coverage(/\.AFTER$/),
      steps: coverage(/\.STEP\d+$/),
      turns: coverage(/\.TURN\d+$/),
    };
  }
  const analysis = readCitations(value);
  const rows: Record<string, ReturnType<typeof review>> = {
    assessment: review(analysis.assessment),
  };
  if (analysis.recommendation) rows["recommendation"] = review(analysis.recommendation);
  analysis.findings.forEach((finding, i) => {
    finding.claims.forEach((entry, j) => {
      rows["F" + (i + 1) + "." + (j + 1)] = review(entry);
    });
  });
  return { distinct: distinct.size, rows };
}

if (import.meta.main) {
  const [, , experiment, path] = process.argv;
  if (experiment !== "itemized" && experiment !== "project-count")
    throw new Error("Choose itemized or project-count");
  const file = path ?? new URL("./cases/" + experiment + ".json", import.meta.url);
  const result = reviewCitations(experiment, JSON.parse(readFileSync(file, "utf8")));
  console.log(
    result.distinct,
    "distinct Records cited. Each column shows Baseline + after the Change.",
  );
  console.table(result.rows);
}
