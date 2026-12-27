export const redacted = "[REDACTED]";
export const omitted = "[OMITTED]";
export const nonTextOmitted = "[non-text content omitted]";
/** Text that stands in for content Friction doesn't save. */
export const markers = [redacted, omitted, nonTextOmitted];

// Without data, a link still counts up to its comma or space, however often "data:" repeats in it.
const dataLink = /\bdata:[^,\s]*(?:(?<=;base64),(?<data>[\w+/=-]+))?/gi;

export function cleanText(value: string) {
  return value
    .toWellFormed()
    .replaceAll("\0", "\uFFFD")
    .replaceAll(dataLink, (link, data?: string) => (data ? nonTextOmitted : link));
}
