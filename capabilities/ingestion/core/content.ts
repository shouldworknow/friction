export const omitted = "[non-text content omitted]";

export function cleanText(value: string) {
  return value
    .toWellFormed()
    .replaceAll("\0", "\uFFFD")
    .replaceAll(/\bdata:[^,\s]*;base64,[\w+/=-]+/gi, omitted);
}
