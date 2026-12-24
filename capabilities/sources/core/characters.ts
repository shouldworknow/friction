/** The start of a text, without half of a character at its end. */
export function prefix(text: string, limit: number) {
  const start = text.slice(0, limit);
  return start.isWellFormed() ? start : start.slice(0, -1);
}

export function shorten(text: string, limit: number) {
  return text.length <= limit ? text : prefix(text, limit - 1) + "…";
}

export function startsCharacter(text: string, offset: number) {
  return text.slice(0, offset).isWellFormed();
}

/** The text around a match, without half of a character at either end. */
export function excerptAround(text: string, match: RegExpExecArray, limit: number) {
  const padding = Math.max(0, Math.floor((limit - match[0].length) / 2));
  const start = Math.max(0, Math.min(match.index - padding, text.length - limit));
  return text.slice(start, start + limit).replace(/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/g, "");
}
