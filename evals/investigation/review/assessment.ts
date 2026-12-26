import { isDeepStrictEqual } from "node:util";
import { Schema } from "effect";
import { conditions, hasEachConditionOnce, inspections } from "../conditions.ts";
import { citations, labelGroup, packetId } from "./packet.ts";
import { TokenUsage } from "../results.ts";

const Text = Schema.String.check(Schema.isNonEmpty());
const Rating = Schema.Literals(["strong", "partial", "missed"]);

const Judgment = Schema.Struct({
  label: Text,
  discovery: Rating,
  accuracy: Rating,
  support: Rating,
  significance: Rating,
  usefulness: Rating,
  excerpt: Text,
  evidence: Schema.NonEmptyArray(Text),
  reason: Text,
});
const Preference = Schema.Struct({
  group: Schema.Int,
  labels: Schema.Array(Text),
  reason: Text,
});
const Review = Schema.Struct({
  id: Text,
  judgments: Schema.NonEmptyArray(Judgment),
  preferences: Schema.NonEmptyArray(Preference),
});

const BlindPacket = Schema.Struct({
  id: Text,
  records: Schema.NonEmptyArray(Schema.Struct({ ref: Text })),
  answers: Schema.Record(Text, Text),
});
type PacketContents = Omit<typeof BlindPacket.Type, "id">;

const ChecklistResult = Schema.Struct({
  stated: Schema.Int,
  facts: Schema.Int,
  cited: Schema.Int,
  sources: Schema.Int,
  missed: Schema.Array(Text),
});
const answered = {
  label: Text,
  valid: Schema.Int,
  unknown: Schema.Array(Text),
  elapsedMs: Schema.Int,
  checklist: Schema.optionalKey(ChecklistResult),
};
const InspectedEntry = Schema.Struct({
  ...answered,
  condition: Schema.Literals(inspections),
  tools: Schema.Int,
  reads: Schema.Int,
  ...TokenUsage.fields,
});
// The analyze command reports neither its analyst's usage nor its commands.
const AnalyzedEntry = Schema.Struct({ ...answered, condition: Schema.Literal("analyze") });
const KeyEntry = Schema.Union([InspectedEntry, AnalyzedEntry]);
const Timeout = Schema.Struct({
  group: Schema.Int,
  condition: Schema.Literals(conditions),
  elapsedMs: Schema.Int,
});
const AnswerKey = Schema.Struct({
  id: Text,
  key: Schema.NonEmptyArray(KeyEntry),
  timeouts: Schema.Array(Timeout),
});

export function assess(packet: unknown, savedKey: unknown, response: unknown) {
  if (!Schema.is(BlindPacket)(packet)) throw new Error("Invalid packet.");
  const { id, ...contents } = packet;
  const { id: keyId, key, timeouts } = Schema.decodeUnknownSync(AnswerKey)(savedKey);
  const { id: reviewId, judgments, preferences } = Schema.decodeUnknownSync(Review)(response);
  if ([packetId(contents), keyId, reviewId].some((other) => other !== id)) {
    throw new Error("Packet mismatch.");
  }

  const labels = Object.keys(contents.answers);
  requireSameLabels(labelsOf(key), labels);
  requireSameLabels(labelsOf(judgments), labels);
  requireEveryTrial(key, timeouts);
  requireFaithfulCitations(key, contents);
  requireValidPreferences(preferences, labels);

  const preferred = new Set(preferences.flatMap((group) => group.labels));
  const rows = key.map((entry) => ({
    ...entry,
    ...groundedJudgment(entry.label, judgments, contents),
    preferred: preferred.has(entry.label),
  }));
  return { id, rows, timeouts };
}

const labelsOf = (entries: readonly { label: string }[]) => entries.map(({ label }) => label);

function requireSameLabels(actual: readonly string[], expected: readonly string[]) {
  if (!isDeepStrictEqual(actual.toSorted(), expected.toSorted())) {
    throw new Error("Missing, duplicate or unexpected labels.");
  }
}

function requireEveryTrial(
  key: readonly (typeof KeyEntry.Type)[],
  timeouts: readonly (typeof Timeout.Type)[],
) {
  const trials = [
    ...key.map(({ label, condition }) => ({ group: labelGroup(label), condition })),
    ...timeouts.map(({ group, condition }) => ({ group: String(group), condition })),
  ];
  const groups = Map.groupBy(trials, ({ group }) => group);
  if (![...groups.values()].every(hasEachConditionOnce)) {
    throw new Error("Missing or repeated condition.");
  }
}

function requireFaithfulCitations(
  key: readonly (typeof KeyEntry.Type)[],
  { answers, records }: PacketContents,
) {
  for (const { label, valid, unknown } of key) {
    if (!isDeepStrictEqual({ valid, unknown }, citations(answers[label] ?? "", records))) {
      throw new Error("Inconsistent citation counts.");
    }
  }
}

function requireValidPreferences(
  preferences: readonly (typeof Preference.Type)[],
  labels: readonly string[],
) {
  const labelsByGroup = Map.groupBy(labels, labelGroup);
  requireSameLabels(
    preferences.map(({ group }) => String(group)),
    [...labelsByGroup.keys()],
  );
  for (const { group, labels: preferred } of preferences) {
    const choices = labelsByGroup.get(String(group)) ?? [];
    const hasRepeats = new Set(preferred).size !== preferred.length;
    if (hasRepeats || !preferred.every((label) => choices.includes(label))) {
      throw new Error("Invalid preference.");
    }
  }
}

function groundedJudgment(
  label: string,
  judgments: readonly (typeof Judgment.Type)[],
  { answers, records }: PacketContents,
) {
  const verdict = judgments.find((candidate) => candidate.label === label);
  const quotesAnswer = verdict && answers[label]?.includes(verdict.excerpt);
  const references = citableReferences(records);
  if (!quotesAnswer || !verdict.evidence.every((ref) => references.has(ref))) {
    throw new Error(`Check excerpt and evidence for ${label}`);
  }
  return verdict;
}

function citableReferences(records: PacketContents["records"]) {
  const references = records.map(({ ref }) => ref);
  const sources = new Set(references.map((ref) => ref.split(".")[0]));
  const positions = references.map((ref) => ref.slice(ref.lastIndexOf(".") + 1));
  return new Set(sources.size === 1 ? [...references, ...positions] : references);
}
