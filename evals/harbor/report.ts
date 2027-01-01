import type { Prepared } from "./cases.ts";
import type { Candidate } from "./packet.ts";
import { knownDepartures, type Reviewed } from "./review.ts";

const row = (cells: readonly (string | number)[]) => `| ${cells.join(" | ")} |`;
const table = (head: readonly string[], rows: readonly (readonly (string | number)[])[]) =>
  [row(head), row(head.map(() => "---")), ...rows.map(row)].join("\n");

/** How many sessions each Claim cites. Coverage alone can't establish support. */
function citations({ runs, compares }: Prepared, { passages }: Candidate) {
  const sides = compares ? ["B.", "C."] : [""];
  const rows = [...passages].flatMap(([ref, { evidence }]) => {
    if (!evidence) return [];
    const reached = sides.map((side) => {
      const all = runs.filter(({ name }) => name.startsWith(side));
      const cited = all.filter(({ session }) =>
        session.records.some((record) => evidence.includes(record.ref)),
      );
      return `${cited.length}/${all.length}`;
    });
    return [[ref, reached.join(" + "), new Set(evidence).size]];
  });
  return table(["Claim", "Sessions", "Records"], rows);
}

/** What can be told about an answer without spending anything on a reviewer. */
export function checkReport(prepared: Prepared, candidate: Candidate, label = "Answer") {
  const departures = knownDepartures(prepared, candidate);
  return [
    `# ${label} · ${prepared.name}`,
    ...(prepared.compares
      ? [departures.length > 0 ? departures.join("\n") : "The Finding is judged as expected."]
      : []),
    "How many sessions each Claim cites. A Claim about every session should reach all of them.",
    citations(prepared, candidate),
  ].join("\n\n");
}

const shownVerdict = ({ verdict, checked }: Reviewed[string]) =>
  checked === undefined ? String(verdict) : `${verdict} (${checked})`;

/** The reviews of one case side by side, and then the reasons for each verdict. */
export function reviewReport(
  prepared: Prepared,
  reviews: readonly { label: string; candidate: Candidate; reviewed: Reviewed }[],
  outdated: readonly string[] = [],
) {
  const keys = Object.keys(prepared.questions);
  const verdicts = keys.map((key) => [
    key,
    ...reviews.map(({ reviewed }) => (reviewed[key] ? shownVerdict(reviewed[key]) : "not asked")),
  ]);
  const reasons = reviews.flatMap(({ label, reviewed }) =>
    Object.entries(reviewed).map(([key, { verdict, passage, reason, evidence }]) =>
      [
        `**${label} · ${key} · ${verdict}**${passage ? ` · ${passage.ref} “${passage.quote}”` : ""}`,
        reason,
        ...(evidence.length > 0 ? [`Records: ${evidence.join(", ")}`] : []),
      ].join("\n\n"),
    ),
  );
  return [
    ...reviews.map(({ label, candidate }) => checkReport(prepared, candidate, label)),
    "A reviewer's judgments are advisory. Read the reasons before acting on them.",
    ...outdated.map(
      (label) => `${label}: this answer or its review is out of date. Request a fresh one.`,
    ),
    table(["Question", ...reviews.map(({ label }) => label)], verdicts),
    ...reasons,
  ].join("\n\n");
}

/** How often each verdict was given across many answers to one case. */
export function tallyReport({ questions }: Prepared, reviews: readonly Reviewed[]) {
  const rows = Object.keys(questions).flatMap((key) => {
    const given = reviews.flatMap((reviewed) => reviewed[key] ?? []);
    const counts = Map.groupBy(given, shownVerdict);
    const shown = [...counts].map(([verdict, { length }]) => `${verdict}: ${length}`);
    return given.length > 0 ? [[key, shown.join(", ")]] : [];
  });
  return table(["Question", "Verdicts"], rows);
}
