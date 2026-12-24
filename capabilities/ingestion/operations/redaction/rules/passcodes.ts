import { captures } from "../spans.ts";

// Require an explicit authentication cue next to the digits. An SMS
// can also mention an error code, request ID or expiry in the same line.
const passcodeLabel =
  /(?:[th]?otp(?:[ _-]?code)?|passcode|one[ _\u2010\u2011-]?time[ _-]?(?:passcode|password|code)|(?:2fa|mfa|authentication|verification|sign[ _\u2010\u2011-]?in|login|sms)[ _-]?code)/
    .source;
const separators = [" ", "\u00a0", "\u202f", "\u2010", "\u2011", "-"];
const digitSeparator = "[" + separators.join("") + "]";
const passcodeDigits = String.raw`(?:\d{3}${digitSeparator}\d{3}|\d{4}${digitSeparator}\d{4}|\d{4,8})`;

const wholeLabel = new RegExp("^" + passcodeLabel + "$", "i");
const wholeValue = new RegExp(String.raw`^\s*(${passcodeDigits})\s*$`, "dg");
const codeAfterLabel = new RegExp(
  String.raw`\b${passcodeLabel}\b[)"'\x60]?(?:\s+(?:is|was)\b)?(?:\s*[:=]\s*|\s+)["'\x60‘“*]{0,2}(${passcodeDigits})\b`,
  "dgi",
);
const codeBeforeLabel = new RegExp(
  String.raw`\b(${passcodeDigits})["'\x60’”*]{0,2}\s+(?:is|as)\s+(?:(?:your|the)\s+)?${passcodeLabel}\b`,
  "dgi",
);

export function* passcodes(text: string) {
  yield* captures(text, codeAfterLabel, "passcode");
  yield* captures(text, codeBeforeLabel, "passcode");
}

export function* passcodeField(text: string, label: string) {
  if (wholeLabel.test(label)) yield* captures(text, wholeValue, "passcode");
}

// The displayed SMS and the submitted value may group the same digits differently.
export function passcodeCopies(value: string) {
  const digits = value.replace(/\D/g, "");
  if (digits.length !== 6 && digits.length !== 8) return [value];
  const half = digits.length / 2;
  const grouped = separators.map((s) => digits.slice(0, half) + s + digits.slice(half));
  return [digits, ...grouped];
}
