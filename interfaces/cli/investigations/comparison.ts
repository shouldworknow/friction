import { countsOf, type Counts, type Difference } from "@friction/analysis/core";
import type { Investigation } from "@friction/investigations/core";
import { inline, lines, sections, text } from "../output.ts";
import { citations, claims, prose } from "./claims.ts";

const effects = {
  improvement: "Improvement",
  regression: "Regression",
  unchanged: "No change",
  unclear: "Can't tell",
} as const satisfies Record<Difference["effect"], string>;

const share = ({ shown, cameUp }: Counts) =>
  cameUp === 0 ? "never came up" : `${shown} of ${cameUp}`;

/** What a Change did, one difference at a time. Nothing for another Investigation. */
export function displayDifferences(
  { sources, comparison }: Investigation,
  removed: ReadonlySet<string>,
) {
  if (!comparison?.result) return [];
  const side = (after: boolean) =>
    sources.filter(({ afterChange }) => afterChange === after).map(({ id }) => id);
  const sides = { before: side(false), after: side(true) };

  const display = (difference: Difference, index: number) => {
    const { effect, title, situation, whatHappened, wasItTheChange } = difference;
    const { before, after } = countsOf(difference, sides);
    return sections([
      lines([
        text`${index + 1}. ${title.replaceAll("\n", " ")}`,
        inline([
          text`   ${effects[effect]}`,
          text`${share(before)} before`,
          text`${share(after)} after`,
        ]),
        ...claims(whatHappened, removed),
      ]),
      difference.sources.length > 0 &&
        lines([
          prose("   ", situation),
          ...difference.sources.flatMap(({ source, note, evidence }) => [
            prose("   ", `${sides.after.includes(source) ? "After" : "Before"}: ${note}`),
            ...citations(evidence, removed),
          ]),
        ]),
      lines([
        text`   ${effect === "unchanged" ? "Why nothing changed" : "Was it the change?"} (interpretation)`,
        prose("   ", wasItTheChange.explanation),
        ...citations(wasItTheChange.evidence, removed),
      ]),
      "whatWouldSettleIt" in difference &&
        lines([
          text`   What would settle it (suggestion)`,
          prose("   ", difference.whatWouldSettleIt),
        ]),
    ]);
  };
  return [comparison.result.finding, ...comparison.result.others].map(display);
}
