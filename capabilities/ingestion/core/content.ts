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
 * What a JSON member holds that Friction doesn't save, going by a label that describes it and the
 * members of its object. The caller decides which labels describe a member.
 */
export function unsavedContent(label: string, members: readonly (readonly [string, unknown])[]) {
  if (label === "_meta") return "metadata";
  if (/^(blob|binary|base64|image_url|input_audio)$/i.test(label)) return "media";
  return label === "data" && members.some(isMediaType) ? "media" : undefined;
}

function isMediaType([name, type]: readonly [string, unknown]) {
  return name === "type" && typeof type === "string" && /^(image|audio|video)$/i.test(type);
}
