import { matchRecord, type RedactedRecord } from "@friction/sources/core";
import { fitTogether, inline, lines, type Output, sections, splitScreens, text } from "./output.ts";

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
function message(speaker: string, said: string) {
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

type Screen = {
  text: Output;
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
    if (previous && fitTogether(previous.text, rendered)) {
      previous.text = sections([previous.text, rendered]);
      previous.last = current;
      continue;
    }
    const parts = splitScreens(rendered);
    for (const [part, output] of parts.entries()) {
      screens.push({
        text: output,
        first: current,
        last: current,
        continued: part > 0,
        continues: part + 1 < parts.length,
      });
    }
  }
  return screens;
}
