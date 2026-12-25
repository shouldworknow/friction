const format =
  /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;

// Saved Records use this UTC form, so timestamps can be compared as text.
export function parseTimestamp(value: string) {
  const time = Date.parse(value);
  if (!format.test(value) || !Number.isFinite(time) || !isCalendarDay(value.slice(0, 10)))
    return undefined;

  const utc = new Date(time).toISOString();
  // An offset can turn a four-digit year into a signed six-digit year.
  return format.test(utc) ? utc : undefined;
}

// Date.parse rolls February 30 into March.
function isCalendarDay(day: string) {
  return new Date(day).toISOString().startsWith(day);
}
