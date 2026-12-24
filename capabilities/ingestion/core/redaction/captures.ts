export function requiredCapture<T>(value: T | undefined) {
  if (value === undefined) throw new Error("Missing capture in a redaction pattern");
  return value;
}
