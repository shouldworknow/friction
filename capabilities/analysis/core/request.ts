import * as Schema from "effect/Schema";

/**
 * What an analyst is asked for. Each kind of request keeps its schema, instructions and rules
 * together, because the instructions name the parts of the answer.
 */
export type AnalysisRequest<Analysis> = {
  readonly instructions: Instructions;
  readonly schema: object;
  readonly validate: (value: unknown) => Analysis;
};

type Instructions = {
  /** What the Records are grouped into. */
  readonly unit: Unit;
  /** How to study the Records. */
  readonly approach: string;
  /** What to answer, and in what form. */
  readonly answer: string;
  /** For the session that checks the draft. */
  readonly check: {
    /** Whether it may add anything. */
    readonly additions: string;
    /** What it checks besides the Claims. */
    readonly parts?: string;
  };
};

type Unit = { readonly one: string; readonly every: string };

export const runs: Unit = { one: "Run", every: "Runs" };
export const sessions: Unit = { one: "session", every: "sessions" };

const strict = { onExcessProperty: "error" } as const;

/** Asks for an answer that fits the schema exactly and then passes `check`, which throws if it doesn't. */
export function analysisRequest<Analysis>(
  answer: Schema.Codec<Analysis, unknown>,
  instructions: Instructions,
  check: (analysis: Analysis) => void,
): AnalysisRequest<Analysis> {
  const decode = Schema.decodeUnknownSync(answer, strict);

  function validate(value: unknown) {
    const analysis = decode(value);
    check(analysis);
    return analysis;
  }

  return { instructions, schema: Schema.toJsonSchemaDocument(answer, strict).schema, validate };
}

// Wording that several kinds of request share.

export const examining = (unit: Unit) =>
  `Examine each Experience, then look for patterns, exceptions and surprises. Compare what helped or hindered the actors with what they achieved. Distinguish what the Records show, what the actors reported afterward and what you infer. Consider counterexamples and limits. For each ${unit.one}, compare what the actor told the person it worked for with what the Records show, including details the actor never read. Report each difference for the ${unit.every} it applies to.`;

export const onlyJson = "Return only JSON matching the supplied schema.";
export const ranking =
  "Rank Findings by consequence for the actor, strength of Evidence, recurrence and relevance to the Investigation Goal.";
export const length = "Use at most 850 words of prose.";
export const noQuota = "There is no required number of Findings.";

type PartOf<Answer> = Answer extends unknown ? keyof Answer : never;

/** Lists what goes in each part of an answer, in the order given. The compiler finds a part left out. */
export function describeParts<Answer>(parts: Record<PartOf<Answer>, string>) {
  return Object.entries<string>(parts)
    .map(([part, description]) => `- ${part}: ${description}`)
    .join("\n");
}
