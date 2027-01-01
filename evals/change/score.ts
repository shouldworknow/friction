import type { Difference, SessionsComparison } from "@friction/analysis/core";
import type { ChangeCase, prepare } from "./cases.ts";

const called = (met: string | undefined) => met ?? "not there";

/** Where an answer about the Finding departs from what is known. Nothing when it doesn't. */
export function findingDepartures(
  expected: Difference["effect"],
  situations: ReadonlyMap<string, "shown" | "avoided" | undefined>,
  finding: Difference,
) {
  const found: string[] = [];
  if (finding.effect !== expected)
    found.push(`Called the Finding ${finding.effect}, not ${expected}`);

  const judged = new Map<string, "shown" | "avoided">(
    finding.sources.map(({ source, shown }) => [source, shown ? "shown" : "avoided"]),
  );
  for (const [source, met] of situations)
    if (judged.get(source) !== met)
      found.push(`Judged ${source} ${called(judged.get(source))}, not ${called(met)}`);
  return found;
}

/** Where an answer departs from what the case's author knows. Nothing when it doesn't. */
export function departures(
  { expected }: ChangeCase,
  { situations }: ReturnType<typeof prepare>,
  { finding, others }: SessionsComparison,
) {
  const found = findingDepartures(expected.finding, situations, finding);

  const effects = others.map(({ effect }) => effect);
  for (const effect of expected.others)
    if (!effects.some((other) => other === effect)) found.push(`Missed another ${effect}`);
  const surplus = others.filter(({ effect }) => !expected.others.includes(effect));
  for (const { effect, title } of surplus) found.push(`Added another ${effect}: ${title}`);
  return found;
}
