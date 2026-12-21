/**
 * How figures read: lengths of time, counts and moments. In one place, so
 * every view says them the same way. Day before month and a 24-hour clock,
 * in English, for now.
 */
// Fields that take numbers read and write them this way too.
export const locale = "en-GB";

const second = 1000;
const minute = 60 * second;
const hour = 60 * minute;
const day = 24 * hour;

export interface FormattedDuration {
  /** For people, such as "1 min 12 s". */
  text: string;
  /** For machines: an ISO 8601 duration, such as "PT1M12S". */
  iso: string;
}

/**
 * A length of time, as precise as helps: milliseconds under a second, tenths
 * under ten seconds, and no seconds past an hour.
 */
export function formatDuration(milliseconds: number): FormattedDuration {
  if (!Number.isFinite(milliseconds) || milliseconds < 0) {
    throw new RangeError(`A duration can't be ${milliseconds} ms.`);
  }
  if (Math.round(milliseconds) < second) {
    const ms = Math.round(milliseconds);
    return { text: `${ms} ms`, iso: `PT${ms / second}S` };
  }
  const tenths = Math.round(milliseconds / 100) / 10;
  if (tenths < 10) return { text: `${tenths} s`, iso: `PT${tenths}S` };
  const seconds = Math.round(milliseconds / second);
  if (seconds < 60) return { text: `${seconds} s`, iso: `PT${seconds}S` };
  if (seconds < 3600) {
    const [m, s] = [Math.floor(seconds / 60), seconds % 60];
    return s === 0
      ? { text: `${m} min`, iso: `PT${m}M` }
      : { text: `${m} min ${s} s`, iso: `PT${m}M${s}S` };
  }
  const minutes = Math.round(milliseconds / minute);
  const [h, m] = [Math.floor(minutes / 60), minutes % 60];
  return m === 0
    ? { text: `${h} h`, iso: `PT${h}H` }
    : { text: `${h} h ${m} min`, iso: `PT${h}H${m}M` };
}

const plurals = new Intl.PluralRules(locale);
const numbers = new Intl.NumberFormat(locale);

/** A count of something, such as "5 Runs", in the singular or plural as it needs. */
export function formatCount(count: number, unit: string, plural = `${unit}s`): string {
  return `${numbers.format(count)} ${plurals.select(count) === "one" ? unit : plural}`;
}

/** How much of a moment shows: its date, its time, both, or both to the second. */
export type MomentShown = "date" | "time" | "dateTime" | "precise";

const dateParts = { day: "numeric", month: "short", year: "numeric" } as const;
const timeParts = { hour: "2-digit", minute: "2-digit", hourCycle: "h23" } as const;
const shownParts: Record<MomentShown, Intl.DateTimeFormatOptions> = {
  date: dateParts,
  time: timeParts,
  dateTime: { ...dateParts, ...timeParts },
  precise: { ...dateParts, ...timeParts, second: "2-digit" },
};

/** A moment, in a time zone: the person's own unless given. */
export function formatTime(moment: Date, shows: MomentShown, timeZone?: string): string {
  return new Intl.DateTimeFormat(locale, { ...shownParts[shows], timeZone }).format(moment);
}

const relative = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });

/**
 * A moment relative to now, such as "3 hours ago", in whole units. Past a few
 * weeks, where relative times blur, its date.
 */
export function formatRelative(moment: Date, now: Date, timeZone?: string): string {
  const offset = moment.getTime() - now.getTime();
  const distance = Math.abs(offset);
  const whole = (unit: number) => Math.trunc(offset / unit);
  if (distance < 45 * second) return "just now";
  if (distance < hour) return relative.format(whole(minute), "minute");
  if (distance < day) return relative.format(whole(hour), "hour");
  if (distance < 28 * day) return relative.format(whole(day), "day");
  return formatTime(moment, "date", timeZone);
}
