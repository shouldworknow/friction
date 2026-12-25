export const redacted = "[REDACTED]";
export const omitted = "[OMITTED]";
export const nonTextOmitted = "[non-text content omitted]";
/** Text that stands in for content Friction doesn't save. */
export const markers = [redacted, omitted, nonTextOmitted];

export function cleanText(value: string) {
  return value
    .toWellFormed()
    .replaceAll("\0", "\uFFFD")
    .replaceAll(/\bdata:[^,\s]*;base64,[\w+/=-]+/gi, nonTextOmitted);
}
