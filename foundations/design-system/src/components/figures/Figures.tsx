import { use } from "react";

import { figure } from "../../../styled-system/recipes";
import { useClientValue, useNow } from "../client.ts";
import { WithinLink } from "../link/within.ts";
import { Tooltip } from "../tooltip/Tooltip.tsx";
import {
  formatCount,
  formatDuration,
  formatRelative,
  formatTime,
  type MomentShown,
} from "./format.ts";

const styles = figure();
const className = styles.root;

export interface TimeProps {
  /**
   * The moment, as a date or an ISO 8601 string with its offset, such as a
   * run's start: "2027-01-04T14:01:40Z". Without one, a server and a browser
   * would read it in different time zones.
   */
  value: Date | string;
  /**
   * How much of it shows, or how long ago it was, such as "3 hours ago", with
   * the exact moment on hover or focus, or on hover alone within a link. Relative times suit recent activity;
   * exact ones suit evidence.
   */
  shows?: MomentShown | "relative";
}

const inBrowser = () => true;

const unknown = "—";

/**
 * A moment, in the person's time zone. A server doesn't know it, so the page
 * shows UTC, said as such, until it has loaded.
 */
export function Time({ value, shows = "dateTime" }: TimeProps) {
  const moment = typeof value === "string" ? new Date(value) : value;
  const local = useClientValue(inBrowser, false);
  if (Number.isNaN(moment.getTime())) return <span className={className}>{unknown}</span>;
  const timeZone = local ? undefined : "UTC";
  const exact = (to: MomentShown) => `${formatTime(moment, to, timeZone)}${local ? "" : " UTC"}`;
  if (shows === "relative") {
    return <Relative moment={moment} exact={exact("precise")} fallback={exact("dateTime")} />;
  }
  return (
    <time dateTime={moment.toISOString()} className={className}>
      {exact(shows)}
    </time>
  );
}

interface RelativeProps {
  moment: Date;
  exact: string;
  fallback: string;
}

function Relative({ moment, exact, fallback }: RelativeProps) {
  const now = useNow();
  const withinLink = use(WithinLink);
  if (now === null) {
    return (
      <time dateTime={moment.toISOString()} className={className}>
        {fallback}
      </time>
    );
  }
  const words = (
    <>
      <span>{formatRelative(moment, now)}</span>
      <span className={styles.spoken}>{` (${exact})`}</span>
    </>
  );
  // Only the link takes focus.
  if (withinLink) {
    return (
      <time dateTime={moment.toISOString()} title={exact} className={className}>
        {words}
      </time>
    );
  }
  return (
    <Tooltip label={exact}>
      <time dateTime={moment.toISOString()} tabIndex={0} className={className}>
        {words}
      </time>
    </Tooltip>
  );
}

export interface DurationProps {
  /** How long, in milliseconds, such as a step's. */
  milliseconds: number;
}

/**
 * A length of time, as precise as helps, such as "850 ms" or "1 min 12 s".
 * Machines read it exactly. A negative one, as from clocks that disagree,
 * reads as none.
 */
export function Duration({ milliseconds }: DurationProps) {
  if (!Number.isFinite(milliseconds)) return <span className={className}>{unknown}</span>;
  const { text, iso } = formatDuration(milliseconds);
  return (
    <time dateTime={iso} className={className}>
      {text}
    </time>
  );
}

export interface CountProps {
  /** How many, such as a finding's runs. */
  count: number;
  /** What's counted, in the singular, such as "run" or "hypothesis". */
  unit: string;
  /** Its plural, such as "runs" or "hypotheses". */
  plural: string;
}

/** A count of something, such as "5 runs", with digits that line up. */
export function Count({ count, unit, plural }: CountProps) {
  return <span className={className}>{formatCount(count, unit, plural)}</span>;
}
