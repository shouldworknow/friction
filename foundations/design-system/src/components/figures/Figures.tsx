import { figure } from "../../../styled-system/recipes";
import { useClientValue, useNow } from "../client.ts";
import {
  formatCount,
  formatDuration,
  formatRelative,
  formatTime,
  type MomentShown,
} from "./format.ts";

const className = figure();

export interface TimeProps {
  /** The moment, as a date or an ISO 8601 string, such as a Run's start. */
  value: Date | string;
  /**
   * How much of it shows, or how long ago it was, such as "3 hours ago", with
   * the exact moment on hover. Relative times suit recent activity; exact
   * ones suit Evidence.
   */
  shows?: MomentShown | "relative";
}

// Whether the page runs in a browser, which knows the person's time zone.
const inBrowser = () => true;

/**
 * A moment, in the person's time zone. A server doesn't know it, so the page
 * shows UTC, said as such, until it has loaded.
 */
export function Time({ value, shows = "dateTime" }: TimeProps) {
  const moment = typeof value === "string" ? new Date(value) : value;
  const local = useClientValue(inBrowser, false);
  const now = useNow();
  const timeZone = local ? undefined : "UTC";
  const exact = (to: MomentShown) => `${formatTime(moment, to, timeZone)}${local ? "" : " UTC"}`;
  const relative = shows === "relative" && now !== null;
  return (
    <time
      dateTime={moment.toISOString()}
      title={relative ? exact("precise") : undefined}
      className={className}
    >
      {relative
        ? formatRelative(moment, now, timeZone)
        : exact(shows === "relative" ? "dateTime" : shows)}
    </time>
  );
}

export interface DurationProps {
  /** How long, in milliseconds, such as a Step's. */
  milliseconds: number;
}

/** A length of time, as precise as helps, such as "850 ms" or "1 min 12 s". */
export function Duration({ milliseconds }: DurationProps) {
  const { text, iso } = formatDuration(milliseconds);
  return (
    <time dateTime={iso} className={className}>
      {text}
    </time>
  );
}

export interface CountProps {
  count: number;
  /** What's counted, in the singular, such as "Run". */
  unit: string;
  /** Its plural, when it isn't the singular with an "s", such as "Evidence". */
  plural?: string;
}

/** A count of something, such as "5 Runs", with digits that line up. */
export function Count({ count, unit, plural }: CountProps) {
  return <span className={className}>{formatCount(count, unit, plural)}</span>;
}
