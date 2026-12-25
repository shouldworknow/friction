import { matchRecord, type RedactedRecord } from "@friction/sources/core";
import { inline, lines, packScreens, sections, text } from "./output.ts";

type DisplayRecord = RedactedRecord & {
  ref?: string;
  importerVersion?: string;
  redactionVersion?: string;
};

function recordHeader(record: DisplayRecord, position: number) {
  const { ref, turn, line, timestamp, originalBytes, truncated } = record;
  const { importerVersion, redactionVersion } = record;
  return inline([
    text`${ref ?? `R${position}`}`,
    text`Turn ${turn}`,
    text`Line ${line}`,
    timestamp !== undefined && text`${timestamp}`,
    importerVersion !== undefined && text`Importer ${importerVersion}`,
    redactionVersion !== undefined && text`Redaction ${redactionVersion}`,
    originalBytes !== undefined && text`${originalBytes} original bytes`,
    truncated && text`TRUNCATED`,
  ]);
}

const recordBody = (record: RedactedRecord) =>
  matchRecord(record, {
    request: ({ text: said }) => message("User", said),
    agent: ({ phase, text: said }) => message(`Agent (${phase})`, said),
    action: ({ server, tool, payloadJson }) =>
      lines([text`  Action  ${server} / ${tool}`, text`  ${payloadJson}`]),
    feedback: ({ actionPosition, status, payloadJson }) =>
      lines([text`  Feedback for R${actionPosition} (${status})`, text`  ${payloadJson}`]),
    omission: () => text`  Omitted interrupted turn`,
  });

// Escape backslashes too, so a recorded "\u001b" differs from a control code spelled out.
export function message(speaker: string, said: string) {
  const [first = "", ...rest] = said.replaceAll("\\", "\\\\").split("\n");
  return lines([text`  ${speaker}  ${first}`, ...rest.map((line) => text`    | ${line}`)]);
}

function display(position: number, record: DisplayRecord) {
  const notes = (record.redactions ?? []).map(
    ({ category, reason }) => text`  Redaction (${category})  ${reason}`,
  );
  return lines([recordHeader(record, position), recordBody(record), ...new Set(notes)]);
}

export function displayRecords(position: number, records: readonly DisplayRecord[]) {
  return sections(records.map((record, index) => display(position + index, record)));
}

export function recordScreens(position: number, records: readonly DisplayRecord[]) {
  const blocks = records.map((record, index) => display(position + index, record));
  return packScreens(blocks).map((screen) => ({
    ...screen,
    first: position + screen.first,
    last: position + screen.last,
  }));
}
