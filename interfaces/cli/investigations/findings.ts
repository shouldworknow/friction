import { analystProducts, type SessionFinding } from "@friction/analysis/core";
import type { Comparison, Investigation } from "@friction/investigations/core";
import { cliCommand, shellQuote, type CliSettings } from "../commands.ts";
import { counted, inline, lines, sections, text } from "../output.ts";
import { displayDifferences } from "./comparison.ts";
import { claims, prose } from "./claims.ts";
import type { Shown } from "./contract.ts";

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

const withoutResult = {
  ...withoutFindings,
  timedOut: "The analyst ran out of time. Compare with fewer later Sources.",
  cancelled: "The analyst was stopped before it finished.",
  interrupted: "Friction didn't save how this Comparison ended.",
} as const satisfies Record<Investigation["progress"], string>;

/** Says that a Comparison had less to compare with than its Finding's Investigation examined. */
const baselineGone = ({ baselineRemoved }: Comparison) =>
  baselineRemoved > 0 &&
  text`${counted(baselineRemoved, "Source")} of the Baseline had been removed before this Comparison.`;

/** What an Investigation found, what to say if it found nothing, and what limits it. */
function displayFound(investigation: Investigation, gone: ReadonlySet<string>) {
  const { progress } = investigation;
  if (investigation.kind === "question")
    return {
      found: investigation.findings.map(finding(gone)),
      without: withoutFindings[progress],
      limit: false,
    } as const;
  return {
    found: displayDifferences(investigation, gone),
    without: withoutResult[progress],
    limit: baselineGone(investigation),
  };
}

/** An Investigation's Findings, with how to open what they cite. */
export function displayFindings(
  settings: CliSettings,
  { workspace, investigation, removed }: typeof Shown.Type,
) {
  const { analyst, sources, records } = investigation;
  const { found, without, limit } = displayFound(investigation, new Set(removed));
  const about = inline([
    text`Analysis by ${analystProducts[analyst]}`,
    text`Workspace ${workspace}`,
    text`${counted(sources.length, "Source")}`,
    text`${counted(records, "Record")}`,
  ]);
  const heading = lines([about, limit]);
  if (found.length === 0) return sections([heading, text`${without}`]);
  return sections([
    heading,
    ...found,
    lines([
      text`Open the Records that a line cites with`,
      text`  ${cliCommand(settings)} sources show <source-id>.R<position> [R<position>...] --workspace=${shellQuote(workspace)}`,
    ]),
  ]);
}
