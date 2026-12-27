import { useAnnounce } from "@friction/design-system";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import type { Moment, SourceTimeline } from "../../contract.ts";
import { withEvidence } from "../paths.ts";
import { isAt } from "../sources/reading.ts";
import { type Cited, type Citing, isSame, recordsCited, sourceLabel } from "./words.ts";

/** What the address says about a page that cites Records: the one open beside it. */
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
export function openedEvidence(citing: Citing, { source = 0, record = 0 }: Opening) {
  const cited = recordsCited(citing);
  return cited.find(isSame({ source, record })) ?? cited[0];
}

/** The line of the session that shows a cited Record. A call's line shows its Feedback too. */
export const momentOf = (timeline: SourceTimeline, { record }: Cited) =>
  timeline.moments.find(isAt(record));

/** The evidence before and after the open one, past whatever is already shown with it. */
export function evidenceAround(citing: Citing, open: Cited, shown: Moment | undefined) {
  const cited = recordsCited(citing);
  const at = cited.findIndex(isSame(open));
  const isShown = (other: Cited) =>
    other.source === open.source && shown !== undefined && isAt(other.record)(shown);
  return {
    previous: cited.slice(0, at).findLast((other) => !isShown(other)),
    next: cited.slice(at + 1).find((other) => !isShown(other)),
  };
}

/** Steps through the evidence, whose place is in the address. */
export function useSteps(path: string, citing: Citing, open: Cited, shown: Moment | undefined) {
  const navigate = useNavigate();
  const { previous, next } = evidenceAround(citing, open, shown);
  const stepTo = (cited: Cited | undefined) =>
    cited && (() => void navigate({ to: withEvidence(path, cited), replace: true }));
  return { onPrevious: stepTo(previous), onNext: stepTo(next) };
}

const openCitation = "main [aria-current=true]";

/** Scrolls to the evidence if so little of it is in the window that someone could miss it. */
function showEvidence() {
  const heading = document.querySelector("[role=complementary][aria-label=Evidence] h2");
  if (heading && heading.getBoundingClientRect().top > window.innerHeight / 2)
    heading.scrollIntoView({ block: "start" });
}

/**
 * Once other evidence opens, says which, and brings its citation and the evidence into view. In a
 * narrow window the evidence is below what cites it, where it would open unseen.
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
    document.querySelector(openCitation)?.scrollIntoView({ block: "nearest" });
    showEvidence();
  }, [announce, opened]);

  // Choosing the citation that's already open changes nothing, but a person still wants to see it.
  useEffect(() => {
    const chosen = ({ target }: MouseEvent) => {
      if (target instanceof Element && target.closest(openCitation)) showEvidence();
    };
    document.addEventListener("click", chosen);
    return () => document.removeEventListener("click", chosen);
  }, []);
}
