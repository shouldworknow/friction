export const redacted = "[REDACTED]";
export const uninspected = "[OMITTED]";
export const omitted = "[non-text content omitted]";
/** Text that stands in for content Friction doesn't save. */
export const markers = [redacted, uninspected, omitted];

export function cleanText(value: string) {
  return value
    .toWellFormed()
    .replaceAll("\0", "\uFFFD")
    .replaceAll(/\bdata:[^,\s]*;base64,[\w+/=-]+/gi, omitted);
}
