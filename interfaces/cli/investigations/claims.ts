import type { Claim } from "@friction/analysis/core";
import { parseRecordRef, recordRef, type SourceId } from "@friction/sources/core";
import { lines, text } from "../output.ts";

// The analyst wrote these words after reading recorded text, so none of them is trusted.
export const prose = (indent: string, said: string) =>
  lines(said.split("\n").map((line) => text`${indent}${line}`));

// A Claim about every turn cites dozens of Records. One line per Source keeps the Claims in view.
export function citations(evidence: readonly string[], removed: ReadonlySet<string>) {
  const positions = new Map<SourceId, Set<number>>();
  const unread = new Set<string>();
  for (const ref of evidence) {
    const cited = parseRecordRef(ref);
    if (!cited) unread.add(ref);
    else positions.set(cited.id, (positions.get(cited.id) ?? new Set()).add(cited.position));
  }
  return [
    ...[...positions].map(([id, cited]) => {
      const [first, ...rest] = [...cited].toSorted((a, b) => a - b);
      const others = rest.map((position) => ` R${position}`).join("");
      return text`     ${recordRef(id, first ?? "")}${others}${removed.has(id) ? " (Source removed)" : ""}`;
    }),
    ...[...unread].map((ref) => text`     ${ref}`),
  ];
}

export const claims = (made: readonly Claim[], removed: ReadonlySet<string>) =>
  made.flatMap(({ statement, evidence }) => [
    prose("   ", statement),
    ...citations(evidence, removed),
  ]);
