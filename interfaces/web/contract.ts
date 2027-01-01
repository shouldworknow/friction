import type { AnalystName } from "@friction/analysis/core";
import type { Investigation as Saved } from "@friction/investigations/core";
import type { Moment, SourceType } from "@friction/sources/core";

export type { AnalystName, Moment, SourceType };

/**
 * What Friction's pages ask of the server. The application injects it with each request, because
 * permissions live in the server's memory and a copy bundled with the pages couldn't grant any.
 * Records are masked, and so are titles as far as a session's first request gives a credential away.
 * What changes something, or reads a session, can answer with a `Problem` and does so after any
 * failure. What reads saved Records or Findings does so only when this explains why they can't be
 * read. Every other failure rejects, with a message that's safe to show.
 */
export interface WebData {
  workspaces: () => Promise<Workspace[]>;
  createWorkspace: (name: string) => Promise<Workspace | Problem>;

  sources: (workspace: string) => Promise<SourceSummary[] | undefined>;
  source: (workspace: string, source: string) => Promise<SourceTimeline | Problem | undefined>;
  /** Records in full, in order, for the ones a person opened. Reads 20 at once at most. */
  records: (
    workspace: string,
    source: string,
    positions: number[],
  ) => Promise<RecordContent[] | Problem>;

  /** The latest first. */
  investigations: (workspace: string) => Promise<InvestigationSummary[] | undefined>;
  investigation: (
    workspace: string,
    investigation: string,
  ) => Promise<Investigation | Problem | undefined>;
  /** Has the analyst look in these Sources, and answers once it started. */
  startInvestigation: (workspace: string, asked: Asked) => Promise<{ id: string } | Problem>;
  /** Has the analyst check what a change did to a Finding. Answers like `startInvestigation`. */
  startComparison: (workspace: string, tried: Tried) => Promise<{ id: string } | Problem>;
  /** Stops the analyst, unless it's done already. */
  stopInvestigation: (workspace: string, investigation: string) => Promise<Problem | undefined>;
  /** Deletes it with its Findings, unless it's gone already. */
  deleteInvestigation: (workspace: string, investigation: string) => Promise<Problem | undefined>;

  /**
   * The latest sessions with something to import, or those whose title and directory hold every word
   * of `search`.
   */
  sessions: (workspace: string, search: string) => Promise<SessionList | Problem>;
  /** Reads and masks a session that `sessions` listed. Saves nothing. */
  review: (workspace: string, session: string) => Promise<Review | Problem>;
  /** Like `records`, from a session under review. */
  reviewedRecords: (review: string, positions: number[]) => Promise<RecordContent[] | Problem>;
  /** Keeps a review for ten more minutes. Answers whether it hadn't ended yet. */
  keepReview: (review: string) => Promise<boolean>;
  confirm: (review: string) => Promise<{ source: string; added: number } | Problem>;
  cancel: (review: string) => Promise<void>;
}

/** Something the person can act on, in words for them. */
export interface Problem {
  problem: string;
}

export interface Workspace {
  id: string;
  name: string;
}

export interface SourceSummary {
  id: string;
  /** The start of the first request. */
  title: string | null;
  agent: SourceType;
  records: number;
  servers: string[];
  calls: number;
  failedCalls: number;
  startedAt: string | null;
}

export interface SourceTimeline extends SourceSummary {
  moments: Moment[];
}

type Progress = Saved["progress"];

interface AboutInvestigation {
  id: string;
  analyst: AnalystName;
  progress: Progress;
  startedAt: string;
}

interface AboutQuestion extends AboutInvestigation {
  kind: "question";
  /** Nothing when a person asked for whatever helps agents or gets in their way. */
  question: string | null;
}

interface AboutComparison extends AboutInvestigation {
  kind: "comparison";
  change: string;
}

/** What a person wants to know, and who should look where. */
export interface Asked {
  question: string | null;
  sources: string[];
  analyst: AnalystName;
}

/** What a person changed to do something about a Finding, and where to look for its effect. */
export interface Tried {
  investigation: string;
  /** Counts the Investigation's Findings from 1. */
  finding: number;
  change: string;
  /** Sources from after the change. */
  after: string[];
  analyst: AnalystName;
}

interface QuestionSummary extends AboutQuestion {
  sources: number;
  findings: number;
}

export interface ComparisonSummary extends AboutComparison {
  sources: number;
  improvements: number;
  regressions: number;
  unchanged: boolean;
  unclear: boolean;
}

export type InvestigationSummary = QuestionSummary | ComparisonSummary;

interface ExaminedSource {
  id: string;
  /** How many of its Records were examined. It may have more by now. */
  records: number;
  /** Nothing once the Source was removed. */
  summary: SourceSummary | null;
}

interface InFull<Examined extends ExaminedSource> {
  /** What it examined, in the order that citations number them. */
  sources: Examined[];
  /** How long the analyst has been looking, and then checking. Nothing once it's done. */
  underWay: { lookingSeconds: number; checkingSeconds: number | null } | null;
}

export interface QuestionInvestigation extends AboutQuestion, InFull<ExaminedSource> {
  findings: Finding[];
  /** The comparisons that check one of its Findings, the first one first. */
  checks: Check[];
}

/** What a change did, against the Sources from before it. */
export interface Comparison
  extends AboutComparison, InFull<ExaminedSource & { afterChange: boolean }> {
  /** The Finding it was meant to address, unless that was deleted. */
  finding: { investigation: string; number: number } | null;
  /** How many Sources from before were removed before it started. */
  baselineRemoved: number;
  /** The one about the Finding first. Nothing unless it finished. */
  differences: Difference[];
}

export type Investigation = QuestionInvestigation | Comparison;

type Effect = "improvement" | "regression" | "unchanged" | "unclear";

/** Of the Sources on one side, where it could have happened and where it did. */
interface Counts {
  shown: number;
  cameUp: number;
  examined: number;
}

export interface Difference {
  effect: Effect;
  title: string;
  summary: string;
  /** When it could have happened, such as "When dates overlapped". */
  situation: string;
  before: Counts;
  after: Counts;
  /** Where the situation came up. Sources and Records count as for a Claim. */
  sources: { source: number; shown: boolean; note: string; records: number[] }[];
  whatHappened: Claim[];
  /** Why nothing changed, where nothing did. */
  wasItTheChange: { explanation: string; cited: CitedSource[] };
  whatWouldSettleIt: string | null;
}

/** A comparison as the Finding that it checks shows it. */
export interface Check {
  id: string;
  finding: number;
  change: string;
  progress: Progress;
  startedAt: string;
  /** What it says about the Finding. Nothing unless it finished. */
  difference: Pick<Difference, "effect" | "title" | "before" | "after"> | null;
}

export interface Finding {
  title: string;
  summary: string;
  whatHappened: Claim[];
  /** Where it went otherwise. */
  exceptions: Claim[];
  whyItMatters: string;
  whatMightHelp: string | null;
}

export interface Claim {
  statement: string;
  cited: CitedSource[];
}

/** The Records of one Source that a Claim cites, in order. */
export interface CitedSource {
  /** Counts the Investigation's Sources from 1. */
  source: number;
  records: number[];
}

export interface RecordContent {
  position: number;
  kind: "request" | "agent" | "action" | "feedback" | "omission";
  format: "text" | "json";
  content: string;
  /** Whether the import kept only the start. */
  truncated: boolean;
}

export interface SessionSummary {
  /** Names the session until Friction restarts. */
  id: string;
  title: string | null;
  agent: SourceType;
  directory: string;
  changedAt: string;
  /** The Source it was imported to, and whether there's more to import since. */
  imported: { source: string; hasNew: boolean } | null;
}

interface SessionList {
  sessions: SessionSummary[];
  /** Whether time ran out before every session was read. Asking again reads further. */
  unfinished: boolean;
  /** Whether there are others. A search finds them. */
  older: boolean;
}

export interface Review {
  /** Names the review for ten minutes. Nothing when there's nothing new to save. */
  id: string | null;
  workspace: string;
  title: string | null;
  agent: SourceType;
  /** The Source that already holds the start of the session. */
  source: string | null;
  /** Tells whether a session read again would save the same. */
  digest: string;
  /** Records from this position on would be added. `moments` holds the whole session. */
  from: number;
  added: number;
  /** Clients that can read what is saved, by the names a developer gave them. */
  clients: string[];
  /** Saved Records that may show a credential Friction now recognizes. */
  exposed: string[];
  moments: Moment[];
}
