import { analystProducts, type SessionFinding } from "@friction/analysis/core";
import type { Investigation } from "@friction/investigations/core";
import { parseRecordRef } from "@friction/sources/core";
import { cliCommand, shellQuote, type CliSettings } from "../commands.ts";
import { counted, inline, lines, sections, text } from "../output.ts";
import type { Shown } from "./contract.ts";

// The analyst wrote these words after reading recorded text, so none of them is trusted.
const prose = (indent: string, said: string) =>
  lines(said.split("\n").map((line) => text`${indent}${line}`));

// A Claim about every turn cites dozens of Records. One line per Source keeps the Claims in view.
function citations(evidence: readonly string[], removed: ReadonlySet<string>) {
  const positions = new Map<string, Set<number>>();
  const unread = new Set<string>();
  for (const ref of evidence) {
    const cited = parseRecordRef(ref);
    if (!cited) unread.add(ref);
    else positions.set(cited.id, (positions.get(cited.id) ?? new Set()).add(cited.position));
  }
  return [
    ...[...positions].map(([id, cited]) => {
      const [first, ...rest] = [...cited].toSorted((a, b) => a - b);
      const others = rest.map((position) => ` R${position}`).join("");
      return text`     ${id}.R${first ?? ""}${others}${removed.has(id) ? " (Source removed)" : ""}`;
    }),
    ...[...unread].map((ref) => text`     ${ref}`),
  ];
}

const claims = (made: SessionFinding["whatHappened"], removed: ReadonlySet<string>) =>
  made.flatMap(({ statement, evidence }) => [
    prose("   ", statement),
    ...citations(evidence, removed),
  ]);

const finding = (removed: ReadonlySet<string>) => (found: SessionFinding, index: number) => {
  const { title, whatHappened, exceptions, whyItMatters, whatMightHelp } = found;
  return sections([
    lines([text`${index + 1}. ${title.replaceAll("\n", " ")}`, ...claims(whatHappened, removed)]),
    exceptions.length > 0 && lines([text`   Exceptions`, ...claims(exceptions, removed)]),
    lines([text`   Why it matters (interpretation)`, prose("   ", whyItMatters)]),
    whatMightHelp !== null &&
      lines([text`   What might help (suggestion)`, prose("   ", whatMightHelp)]),
  ]);
};

const withoutFindings = {
  finished: "The analyst found nothing worth bringing to your attention.",
  timedOut: "The analyst ran out of time. Name fewer Sources or ask a narrower question.",
  cancelled: "The analyst was stopped before it finished, so there are no Findings.",
  failed: "The analyst ended without an answer that Friction can use.",
  underWay: "The analyst is still at work.",
  interrupted: "Friction didn't save how this Investigation ended, so it has no Findings.",
} as const satisfies Record<Investigation["progress"], string>;

/** An Investigation's Findings, with how to open what they cite. */
export function displayFindings(
  settings: CliSettings,
  { workspace, investigation, removed = [] }: typeof Shown.Type,
) {
  const { analyst, progress, sources, records, findings } = investigation;
  const heading = inline([
    text`Analysis by ${analystProducts[analyst]}`,
    text`Workspace ${workspace}`,
    text`${counted(sources.length, "Source")}`,
    text`${counted(records, "Record")}`,
  ]);
  if (findings.length === 0) return sections([heading, text`${withoutFindings[progress]}`]);
  return sections([
    heading,
    ...findings.map(finding(new Set(removed))),
    lines([
      text`Open the Records that a line cites with`,
      text`  ${cliCommand(settings)} sources show <source-id>.R<position> [R<position>...] --workspace=${shellQuote(workspace)}`,
    ]),
  ]);
}
