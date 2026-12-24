import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Schema } from "effect";
import { conditions } from "./investigator.ts";
import { cases } from "./cases.ts";
import { citations, packetId } from "./review.ts";

const text = Schema.String.check(Schema.isNonEmpty());
const rating = Schema.Literals(["strong", "partial", "missed"]);
const review = Schema.Struct({
  id: text,
  judgments: Schema.NonEmptyArray(
    Schema.Struct({
      label: text,
      discovery: rating,
      accuracy: rating,
      support: rating,
      significance: rating,
      usefulness: rating,
      excerpt: text,
      evidence: Schema.NonEmptyArray(text),
      reason: text,
    }),
  ),
  preferences: Schema.NonEmptyArray(
    Schema.Struct({ group: Schema.Int, labels: Schema.Array(text), reason: text }),
  ),
});

const blindPacket = Schema.Struct({
  id: text,
  records: Schema.NonEmptyArray(Schema.Struct({ ref: text })),
  answers: Schema.Record(text, text),
});
const mapping = Schema.Struct({
  id: text,
  key: Schema.NonEmptyArray(
    Schema.Struct({
      label: text,
      condition: Schema.Literals(conditions),
      valid: Schema.Int,
      unknown: Schema.Array(text),
      tools: Schema.Int,
      reads: Schema.Int,
      elapsedMs: Schema.Int,
      input_tokens: Schema.Int,
      output_tokens: Schema.Int,
      cached_input_tokens: Schema.optionalKey(Schema.Int),
    }),
  ),
});

function sameSet(actual: readonly string[], expected: readonly string[]) {
  const values = new Set(actual);
  if (
    values.size !== actual.length ||
    values.size !== expected.length ||
    expected.some((v) => !values.has(v))
  )
    throw new Error("Missing, duplicate or unexpected labels.");
}

function preferences(groups: (typeof review.Type)["preferences"], labels: string[]) {
  sameSet(
    groups.map((g) => String(g.group)),
    Array.from(new Set(labels.map((l) => l.slice(0, 1)))),
  );
  const chosen = new Set<string>();
  for (const group of groups) {
    for (const label of group.labels) {
      if (!labels.includes(label) || !label.startsWith(String(group.group)) || chosen.has(label))
        throw new Error("Invalid preference.");
      chosen.add(label);
    }
  }
  return chosen;
}

function verifyKey(key: (typeof mapping.Type)["key"], body: Omit<typeof blindPacket.Type, "id">) {
  const groups = Map.groupBy(key, (entry) => entry.label.slice(0, 1));
  for (const entries of groups.values()) {
    if (
      entries.length !== conditions.length ||
      new Set(entries.map((e) => e.condition)).size !== conditions.length
    )
      throw new Error("Missing or repeated condition.");
  }
  for (const entry of key) {
    const actual = citations(body.answers[entry.label] ?? "", body.records);
    if (entry.valid !== actual.valid || entry.unknown.join(",") !== actual.unknown.join(","))
      throw new Error("Inconsistent citation counts.");
  }
}

export function assess(packet: unknown, key: unknown, response: unknown) {
  if (!Schema.is(blindPacket)(packet)) throw new Error("Invalid packet.");
  const { id, ...body } = packet;
  const map = Schema.decodeUnknownSync(mapping)(key);
  const assessment = Schema.decodeUnknownSync(review)(response);
  if (id !== packetId(body) || map.id !== id || assessment.id !== id)
    throw new Error("Packet mismatch.");
  const labels = Object.keys(body.answers);
  sameSet(
    map.key.map((row) => row.label),
    labels,
  );
  sameSet(
    assessment.judgments.map((j) => j.label),
    labels,
  );
  verifyKey(map.key, body);
  const chosen = preferences(assessment.preferences, labels);
  const refs = new Set(body.records.map((r) => r.ref));
  if (new Set([...refs].map((ref) => ref.split(".")[0])).size === 1) {
    for (const { ref } of body.records) refs.add(ref.slice(ref.lastIndexOf(".") + 1));
  }
  return map.key.map((entry) => {
    const verdict = assessment.judgments.find((j) => j.label === entry.label);
    if (
      !verdict ||
      !body.answers[entry.label]?.includes(verdict.excerpt) ||
      verdict.evidence.some((ref) => !refs.has(ref))
    )
      throw new Error("Check excerpt and evidence for " + entry.label);
    return { ...entry, ...verdict, preferred: chosen.has(entry.label) };
  });
}

type Row = ReturnType<typeof assess>[number];

export function summarize(rows: readonly Row[]) {
  return conditions.map((condition) => {
    const group = rows.filter((row) => row.condition === condition);
    const strong = (
      dimension: "discovery" | "support" | "accuracy" | "usefulness" | "significance",
    ) => group.filter((row) => row[dimension] === "strong").length;
    return {
      condition,
      answers: group.length,
      discovery: strong("discovery"),
      accuracy: strong("accuracy"),
      support: strong("support"),
      significance: strong("significance"),
      usefulness: strong("usefulness"),
      preferred: group.filter((row) => row.preferred).length,
      uncited: group.filter((row) => !row.valid).length,
      unknown: group.filter((row) => row.unknown.length).length,
      tools: group.reduce((n, row) => n + row.tools, 0),
      meanSeconds:
        Math.round(group.reduce((n, row) => n + row.elapsedMs, 0) / group.length / 100) / 10,
      meanInput: Math.round(group.reduce((n, row) => n + row.input_tokens, 0) / group.length),
      meanOutput: Math.round(group.reduce((n, row) => n + row.output_tokens, 0) / group.length),
    };
  });
}

function readCase(dir: string, name: string) {
  const load = (part: string): unknown =>
    JSON.parse(readFileSync(join(dir, name + "-" + part + ".json"), "utf8"));
  const packet = load("blind");
  if (!Schema.is(blindPacket)(packet)) throw new Error("Invalid packet.");
  return { id: packet.id, rows: assess(packet, load("key"), load("review")) };
}

export function readSuite(dir: string) {
  const manifest: unknown = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
  const { repeats } = Schema.decodeUnknownSync(
    Schema.Struct({ repeats: Schema.Literals([1, 2, 3]) }),
  )(manifest);
  const seen = new Set<string>();
  return cases.flatMap((c) => {
    const { id, rows } = readCase(dir, c.id);
    if (rows.length !== repeats * conditions.length)
      throw new Error("Incorrect number of repetitions for " + c.id);
    if (seen.has(id)) throw new Error("Duplicate packet for " + c.id);
    seen.add(id);
    return rows;
  });
}

function detail(rows: Row[]) {
  console.table(rows, [
    "label",
    "condition",
    "discovery",
    "accuracy",
    "support",
    "significance",
    "usefulness",
    "preferred",
  ]);
  console.table(rows, [
    "label",
    "valid",
    "unknown",
    "tools",
    "reads",
    "elapsedMs",
    "input_tokens",
    "cached_input_tokens",
    "output_tokens",
  ]);
}

if (import.meta.main) {
  const [dir, name] = process.argv.slice(2);
  if (!dir || !name || (name !== "--all" && !cases.some((c) => c.id === name)))
    throw new Error("Usage: node evals/investigation/report.ts <run-directory> <case|--all>");
  if (name === "--all") {
    const rows = readSuite(dir);
    console.log("Strong judgments by dimension. Preferences include ties.");
    console.table(summarize(rows));
  } else detail(readCase(dir, name).rows);
}
