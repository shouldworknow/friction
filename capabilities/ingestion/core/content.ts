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

/**
 * What stands in for a JSON member that Friction doesn't save, if it is one, going by the labels
 * that describe it and the members of its object.
 */
export function unsavedMarker(
  labels: readonly string[],
  members: readonly (readonly [string, unknown])[],
) {
  if (labels.includes("_meta")) return redacted;
  const isMedia = labels.some((label) =>
    /^(blob|binary|base64|image_url|input_audio)$/i.test(label),
  );
  const isMediaData = labels.includes("data") && members.some(isMediaType);
  return isMedia || isMediaData ? nonTextOmitted : undefined;
}

function isMediaType([name, type]: readonly [string, unknown]) {
  return name === "type" && typeof type === "string" && /^(image|audio|video)$/i.test(type);
}
