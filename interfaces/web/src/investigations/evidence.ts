import { useAnnounce } from "@friction/design-system";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import type { Finding, Moment, SourceTimeline } from "../../contract.ts";
import { withEvidence } from "../paths.ts";
import { isAt } from "../sources/reading.ts";
import { type Cited, isSame, recordsCited, sourceLabel } from "./words.ts";

/** What the address says about a Finding: the Record open beside it. */
export type Opening = Partial<Cited>;

const position = (given: unknown) => {
  const number = Number(given);
  return Number.isSafeInteger(number) && number > 0 ? number : undefined;
};

export function openingFrom({ source, record }: { [name: string]: unknown }): Opening {
  const [from, at] = [position(source), position(record)];
  return from !== undefined && at !== undefined ? { source: from, record: at } : {};
}

/** The cited Record that the address names, or else the first one. */
export function openedEvidence(finding: Finding, { source = 0, record = 0 }: Opening) {
  const cited = recordsCited(finding);
  return cited.find(isSame({ source, record })) ?? cited[0];
}

/** The line of the session that shows a cited Record. A call's line shows its Feedback too. */
export const momentOf = (timeline: SourceTimeline, { record }: Cited) =>
  timeline.moments.find(isAt(record));

/** The evidence before and after the open one, past whatever is already shown with it. */
export function evidenceAround(finding: Finding, open: Cited, shown: Moment | undefined) {
  const cited = recordsCited(finding);
  const at = cited.findIndex(isSame(open));
  const isShown = (other: Cited) =>
    other.source === open.source && shown !== undefined && isAt(other.record)(shown);
  return {
    previous: cited.slice(0, at).findLast((other) => !isShown(other)),
    next: cited.slice(at + 1).find((other) => !isShown(other)),
  };
}

/** Steps through the evidence, whose place is in the address. */
export function useSteps(path: string, finding: Finding, open: Cited, shown: Moment | undefined) {
  const navigate = useNavigate();
  const { previous, next } = evidenceAround(finding, open, shown);
  const stepTo = (cited: Cited | undefined) =>
    cited && (() => void navigate({ to: withEvidence(path, cited), replace: true }));
  return { onPrevious: stepTo(previous), onNext: stepTo(next) };
}

/** Whether so little of what follows a heading is in the window that someone could miss it. */
const isMostlyBelow = (heading: Element) =>
  heading.getBoundingClientRect().top > window.innerHeight / 2;

/**
 * Once other evidence opens, says which, and brings its citation and the evidence into view. In a
 * narrow window the evidence is below the Finding, where it would open unseen.
 */
export function useShowsOpened(open: Cited) {
  const announce = useAnnounce();
  const { name } = sourceLabel(open);
  const opened = `${name}, record ${open.record}`;
  const shown = useRef(opened);
  useEffect(() => {
    if (shown.current === opened) return;
    shown.current = opened;
    announce(opened);
    document.querySelector("main [aria-current=true]")?.scrollIntoView({ block: "nearest" });
    const evidence = document.querySelector("[role=complementary][aria-label=Evidence] h2");
    if (evidence && isMostlyBelow(evidence)) evidence.scrollIntoView({ block: "start" });
  }, [announce, opened]);
}
