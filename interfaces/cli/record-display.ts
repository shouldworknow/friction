import type { RedactedRecord } from "@friction/sources/core";

// Treat transcript text as untrusted terminal data, including bidi controls.
export function visible(value: string) {
  return value.replaceAll(
    /[\p{Cc}\p{Bidi_Control}\p{Zl}\p{Zp}]/gu,
    (char) => "\\u" + char.charCodeAt(0).toString(16).padStart(4, "0"),
  );
}

function message(text: string) {
  return text
    .split("\n")
    .map((line) => visible(line.replaceAll("\\", "\\\\")))
    .join("\n    | ");
}

type DisplayRecord = RedactedRecord & {
  ref?: string;
  importerVersion?: string;
  redactionVersion?: string;
};
function recordHeader(record: DisplayRecord, position: number) {
  const { turn, line, timestamp, originalBytes, truncated } = record;
  return [
    record.ref ?? "R" + position,
    "Turn " + turn,
    "Line " + line,
    timestamp && visible(timestamp),
    record.importerVersion && "Importer " + visible(record.importerVersion),
    record.redactionVersion && "Redaction " + visible(record.redactionVersion),
    originalBytes === undefined ? undefined : originalBytes + " original bytes",
    truncated ? "TRUNCATED" : undefined,
  ]
    .filter(Boolean)
    .join(" · ");
}

function display(position: number, record: DisplayRecord) {
  const header = recordHeader(record, position);
  let body: string;
  switch (record.kind) {
    case "agent":
      body = "Agent (" + record.phase + ")  " + message(record.text);
      break;
    case "request":
      body = "User  " + message(record.text);
      break;
    case "omission":
      body = "Omitted interrupted turn";
      break;
    case "action":
      body =
        "Action  " +
        visible(record.server) +
        " / " +
        visible(record.tool) +
        "\n  " +
        visible(record.payloadJson);
      break;
    case "feedback":
      body =
        "Feedback for R" +
        record.actionPosition +
        " (" +
        record.status +
        ")\n  " +
        visible(record.payloadJson);
      break;
  }
  const notes = new Set<string>();
  for (const { category, reason } of record.redactions ?? [])
    notes.add(`Redaction (${category})  ${visible(reason)}`);
  for (const { reason } of record.acknowledgedWarnings ?? [])
    notes.add("Acknowledged warning  " + visible(reason));
  return [header, body, ...notes].join("\n  ");
}

export function displayRecords(position: number, records: readonly DisplayRecord[]) {
  return records.map((record, index) => display(position + index, record)).join("\n\n");
}

type Screen = {
  text: string;
  first: number;
  last: number;
  continued: boolean;
  continues: boolean;
};

// Pack short Records together. Only split a Record when it cannot fit on a screen of its own.
export function recordScreens(position: number, records: readonly DisplayRecord[]) {
  const screens: Screen[] = [];
  for (const [index, record] of records.entries()) {
    const current = position + index;
    const rendered = display(current, record);
    const previous = screens.at(-1);
    if (previous && fits(previous.text, rendered)) {
      previous.text += "\n\n" + rendered;
      previous.last = current;
      continue;
    }
    const parts = textScreens(rendered);
    for (const [part, text] of parts.entries()) {
      screens.push({
        text,
        first: current,
        last: current,
        continued: part > 0,
        continues: part + 1 < parts.length,
      });
    }
  }
  return screens;
}

const screenSize = 4096;
const screenLines = 40;

function fits(previous: string, next: string) {
  return (
    previous.length + next.length + 2 <= screenSize &&
    previous.split("\n").length + next.split("\n").length <= screenLines
  );
}

// Keep long previews within scrollback without writing a temporary file or
// dividing a UTF-16 surrogate pair.
function textScreens(text: string) {
  const screens: string[] = [];
  let start = 0;
  let lines = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "\n") lines++;
    if (i + 1 - start >= screenSize || lines >= screenLines) {
      const end = i + ((text.codePointAt(i) ?? 0) > 0xffff ? 2 : 1);
      screens.push(text.slice(start, end));
      start = end;
      lines = 0;
    }
  }
  if (start < text.length) screens.push(text.slice(start));
  return screens;
}
