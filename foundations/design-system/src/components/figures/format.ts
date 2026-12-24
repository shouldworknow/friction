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

// The exact length, for machines, such as "PT1H1M1S" or "PT4.249S".
function isoDuration(milliseconds: number): string {
  const whole = Math.round(milliseconds);
  const [h, m] = [Math.floor(whole / hour), Math.floor((whole % hour) / minute)];
  const s = (whole % minute) / second;
  const parts = `${h ? `${h}H` : ""}${m ? `${m}M` : ""}${s || (!h && !m) ? `${s}S` : ""}`;
  return `PT${parts}`;
}

// What people read, as precise as helps.
function durationText(milliseconds: number): string {
  if (Math.round(milliseconds) < second) return `${Math.round(milliseconds)} ms`;
  const tenths = Math.round(milliseconds / 100) / 10;
  if (tenths < 10) return `${tenths} s`;
  const seconds = Math.round(milliseconds / second);
  if (seconds < 60) return `${seconds} s`;
  if (seconds < 3600) {
    const [m, s] = [Math.floor(seconds / 60), seconds % 60];
    return s === 0 ? `${m} min` : `${m} min ${s} s`;
  }
  const minutes = Math.round(milliseconds / minute);
  const [h, m] = [Math.floor(minutes / 60), minutes % 60];
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/**
 * A length of time, as precise as helps people: milliseconds under a second,
 * tenths under ten seconds, and no seconds past an hour. Machines get it
 * exactly. A negative length, as from clocks that disagree, reads as none.
 */
export function formatDuration(milliseconds: number): FormattedDuration {
  if (!Number.isFinite(milliseconds)) {
    throw new RangeError(`A duration can't be ${milliseconds} ms.`);
  }
  const length = Math.max(0, milliseconds);
  return { text: durationText(length), iso: isoDuration(length) };
}

const plurals = new Intl.PluralRules(locale);
const numbers = new Intl.NumberFormat(locale);

/** A number on its own, such as how many more there are, with its thousands separated. */
export function formatNumber(count: number): string {
  return numbers.format(count);
}

/**
 * A count of something, such as "5 runs", in the singular or plural as it
 * needs. The plural is given, since many of the things counted, such as
 * hypotheses and evidence, don't take an "s".
 */
export function formatCount(count: number, unit: string, plural: string): string {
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

// Making a format is slow, and a page may show hundreds of moments.
const formats = new Map<string, Intl.DateTimeFormat>();
function dateFormat(options: Intl.DateTimeFormatOptions, key: string) {
  let format = formats.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(locale, options);
    formats.set(key, format);
  }
  return format;
}

/** A moment, in a time zone: the person's own unless given. */
export function formatTime(moment: Date, shows: MomentShown, timeZone?: string): string {
  return dateFormat({ ...shownParts[shows], timeZone }, `${shows} ${timeZone}`).format(moment);
}

// The day a moment falls on in a time zone, as days since 1970.
function calendarDay(moment: Date, timeZone?: string): number {
  const parts = dateFormat(
    { year: "numeric", month: "numeric", day: "numeric", timeZone },
    `day ${timeZone}`,
  ).formatToParts(moment);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((each) => each.type === type)?.value);
  return Date.UTC(part("year"), part("month") - 1, part("day")) / day;
}

const relative = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });

/**
 * A moment relative to now, such as "3 hours ago", in whole units. Days count
 * by the calendar in the time zone, so "yesterday" means the day before
 * today. Past a few weeks, where relative times blur, its date.
 */
export function formatRelative(moment: Date, now: Date, timeZone?: string): string {
  const offset = moment.getTime() - now.getTime();
  const distance = Math.abs(offset);
  const whole = (unit: number) => Math.trunc(offset / unit);
  if (distance < minute) return "just now";
  if (distance < hour) return relative.format(whole(minute), "minute");
  if (distance < day) return relative.format(whole(hour), "hour");
  const days = calendarDay(moment, timeZone) - calendarDay(now, timeZone);
  if (Math.abs(days) < 28) return relative.format(days, "day");
  return formatTime(moment, "date", timeZone);
}
