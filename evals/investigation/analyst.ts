import { request, type IncomingMessage } from "node:http";
import { json } from "node:stream/consumers";
import { setTimeout as pause } from "node:timers/promises";
import {
  SessionFindings,
  type AnalystTimedOut,
  type SessionFinding,
} from "@friction/analysis/core";
import { Schema } from "effect";
import type { Investigator } from "./investigators/investigator.ts";
import type { SavedTrial } from "./results.ts";
import type { Workspace } from "./workspace.ts";

const Extent = Schema.Struct({ sources: Schema.Int, records: Schema.Int });
const Analyzed = Schema.Struct({
  investigation: Schema.Struct({
    sources: Schema.Array(Schema.Unknown),
    records: Schema.Int,
    findings: SessionFindings,
  }),
});
const Refused = Schema.Struct({ failure: Schema.Struct({ _tag: Schema.String }) });
const failureName = (body: unknown) =>
  Schema.is(Refused)(body) ? body.failure["_tag"] : "unknown";

// The request the analyze command sends to the local server. fetch would give up after five
// minutes without a response, and an Analysis can take longer.
async function send({ analyses }: Workspace, body: object, signal?: AbortSignal) {
  const response = await new Promise<IncomingMessage>((resolve, reject) => {
    const { url, authorization } = analyses;
    const headers = { authorization, "content-type": "application/json" };
    const call = request(url, { method: "POST", agent: false, headers, signal }, resolve);
    call.on("error", reject).end(JSON.stringify(body));
  });
  return { status: response.statusCode, body: await json(response) };
}

const longestToEnd = 10_000;

// A Workspace has one Analysis under way at a time. When a trial reaches its limit, the server
// takes a moment to end its Analysis, and refuses the next trial's until then. A refusal sends
// nothing to an analyst, so asking again changes nothing about the trial.
async function sendOnceFree(workspace: Workspace, analysis: object, limit: AbortSignal) {
  const giveUp = Date.now() + longestToEnd;
  let reply = await send(workspace, analysis, limit);
  while (failureName(reply.body) === "AnotherUnderWay" && Date.now() < giveUp) {
    await pause(50, undefined, { signal: limit });
    reply = await send(workspace, analysis, limit);
  }
  return reply;
}

function chosen({ analyses, sourceIds }: Workspace) {
  return { selection: { type: "name", name: analyses.workspace }, sources: sourceIds };
}

function requireWholeCase({ sources, records }: typeof Extent.Type, workspace: Workspace) {
  if (sources !== workspace.sourceIds.length || records !== workspace.records.length) {
    throw new Error("An Analysis would not examine every Record of the case.");
  }
}

/** What an Analysis of the case would examine. No analyst starts. */
export async function planAnalysis(workspace: Workspace) {
  const { status, body } = await send(workspace, { action: "plan", ...chosen(workspace) });
  if (status !== 200) throw new Error("The case cannot be analyzed.");
  const { sources, records } = Schema.decodeUnknownSync(Extent)(body);
  requireWholeCase({ sources, records }, workspace);
  return { sources, records };
}

// Complete refs beside each Claim, as the reviewer and the citation counts need them. The command
// itself prints one line per Source, with only the first ref of each written out.
const claims = (made: SessionFinding["whatHappened"]) =>
  made.flatMap(({ statement, evidence }) => [
    statement,
    `Records: ${[...new Set(evidence)].join(", ")}`,
  ]);

function answerText(findings: readonly SessionFinding[]) {
  if (findings.length === 0) return "Found nothing worth bringing to your attention.";
  return findings
    .map(({ title, summary, whatHappened, exceptions, whyItMatters, whatMightHelp }, index) =>
      [
        `${index + 1}. ${title}`,
        summary,
        ...claims(whatHappened),
        ...(exceptions.length > 0 ? ["Exceptions", ...claims(exceptions)] : []),
        `Why it matters (interpretation): ${whyItMatters}`,
        ...(whatMightHelp === null ? [] : [`What might help (suggestion): ${whatMightHelp}`]),
      ].join("\n"),
    )
    .join("\n\n");
}

// The analyst reached the six minutes that the command gives each of its two sessions.
const timedOutByCommand = (body: unknown) =>
  failureName(body) === ("AnalystTimedOut" satisfies AnalystTimedOut["_tag"]);

/**
 * Answers the question with the Findings of Friction's analyze command over the case's Sources.
 * The analyst is the investigator's product, signed in from the same profile. The limit aborts
 * once the trial's time is up. It covers the whole Analysis, both of its sessions, and reaching
 * it stops the analyst.
 */
export async function analyzeSources(
  { command: analyst, profileVariable }: Investigator,
  question: string,
  workspace: Workspace,
  limit: AbortSignal,
): Promise<SavedTrial> {
  const condition = "analyze";
  const sent = { analyst, question, sources: workspace.sourceIds };
  const agentHome = process.env[profileVariable];
  const analysis = {
    action: "analyze",
    ...chosen(workspace),
    analyst,
    question,
    ...(agentHome && { agentHome }),
  };

  const started = Date.now();
  const reply = await sendOnceFree(workspace, analysis, limit).catch(() => {
    if (limit.aborted) return undefined;
    throw new Error("The Analysis failed (no response).");
  });
  const elapsedMs = Date.now() - started;

  if (reply === undefined || timedOutByCommand(reply.body)) {
    return { condition, elapsedMs, timedOut: true };
  }
  if (reply.status !== 200) throw new Error(`The Analysis failed (${failureName(reply.body)}).`);

  const { investigation } = Schema.decodeUnknownSync(Analyzed)(reply.body);
  const { sources, records, findings } = investigation;
  const examined = { sources: sources.length, records };
  requireWholeCase(examined, workspace);
  return { condition, elapsedMs, answer: answerText(findings), sent, examined, findings };
}
