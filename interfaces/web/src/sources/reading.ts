import { useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef } from "react";
import type { Moment } from "../../contract.ts";
import { withRecord } from "../paths.ts";
import { isFailed } from "./words.ts";

/** What the address says about a timeline: the open Record, and whether to show only failed calls. */
export interface Reading {
  record?: number;
  failed?: true;
}

export function readingFrom({ record, failed }: { [name: string]: unknown }): Reading {
  const position = Number(record);
  return {
    ...(Number.isSafeInteger(position) && position > 0 && { record: position }),
    ...((failed === true || failed === "true") && { failed: true as const }),
  };
}

export const canOpen = (moment: Moment) => moment.kind !== "omission";

/** The chosen Record, or the one worth seeing first. */
export function openedMoment(
  moments: readonly Moment[],
  { record }: Reading,
  first: (moment: Moment) => boolean = isFailed,
) {
  const available = moments.filter(canOpen);
  return available.find(isAt(record)) ?? available.find(first) ?? available[0];
}

/** Whether a line shows a Record. A call's line shows its Feedback too. */
export const isAt = (record: number | undefined) => (moment: Moment) =>
  moment.position === record || (moment.kind === "call" && moment.feedbackPosition === record);

/** The lines around the open one, which a filter can leave out. */
export function neighbours(listed: readonly Moment[], open: number) {
  return {
    previous: listed.findLast(({ position }) => position < open),
    next: listed.find(({ position }) => position > open),
  };
}

/** Reads a timeline whose place is in the address, so that a link leads to the same Record. */
export function useReading(
  path: string,
  moments: readonly Moment[],
  reading: Reading,
  opened?: Moment,
) {
  const navigate = useNavigate();
  const failed = reading.failed === true;
  useKeepInView(opened?.position);
  const listed = moments.filter((moment) => canOpen(moment) && (!failed || isFailed(moment)));
  const { previous, next } = neighbours(listed, opened?.position ?? 0);
  const linkTo = useCallback(
    (position: number) => withRecord(path, position, failed),
    [path, failed],
  );
  const stepTo = (moment: Moment | undefined) =>
    moment && (() => void navigate({ to: linkTo(moment.position), replace: true }));

  return {
    failed,
    linkTo,
    onPrevious: stepTo(previous),
    onNext: stepTo(next),
    showOnlyFailed: (only: boolean) =>
      void navigate({
        to: path,
        search: { ...(opened && { record: opened.position }), ...(only && { failed: true }) },
        replace: true,
      }),
  };
}

/** Brings the chosen line into view when it changes, such as by stepping to the next one. */
function useKeepInView(position: number | undefined) {
  const shown = useRef(position);
  useEffect(() => {
    if (shown.current === position) return;
    shown.current = position;
    document.querySelector("main [aria-current=true]")?.scrollIntoView({ block: "nearest" });
  }, [position]);
}
