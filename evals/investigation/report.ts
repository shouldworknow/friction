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
      checklist: Schema.optionalKey(
        Schema.Struct({
          stated: Schema.Int,
          facts: Schema.Int,
          cited: Schema.Int,
          sources: Schema.Int,
          missed: Schema.Array(text),
        }),
      ),
    }),
  ),
  timeouts: Schema.Array(
    Schema.Struct({
      group: Schema.Int,
      condition: Schema.Literals(conditions),
      elapsedMs: Schema.Int,
    }),
  ),
});
type Mapping = typeof mapping.Type;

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

// Every condition answers or times out exactly once in each group.
function verifyGroups({ key, timeouts }: Mapping) {
  const trials = [
    ...key.map((entry) => ({ group: entry.label.slice(0, 1), condition: entry.condition })),
    ...timeouts.map((entry) => ({ group: String(entry.group), condition: entry.condition })),
  ];
  for (const entries of Map.groupBy(trials, (entry) => entry.group).values()) {
    if (
      entries.length !== conditions.length ||
      new Set(entries.map((e) => e.condition)).size !== conditions.length
    )
      throw new Error("Missing or repeated condition.");
  }
}

function verifyKey(map: Mapping, body: Omit<typeof blindPacket.Type, "id">) {
  verifyGroups(map);
  for (const entry of map.key) {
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
  verifyKey(map, body);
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
      throw new Error(`Check excerpt and evidence for ${entry.label}`);
    return { ...entry, ...verdict, preferred: chosen.has(entry.label) };
  });
}

type Row = ReturnType<typeof assess>[number];

type Timeout = Mapping["timeouts"][number];

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

function checklistTotals(group: readonly Row[]) {
  const checks = group.flatMap((row) => (row.checklist ? [row.checklist] : []));
  const total = (count: "stated" | "facts" | "cited" | "sources") =>
    checks.reduce((sum, checked) => sum + checked[count], 0);
  if (!checks.length) return { factsStated: "", sourcesCited: "" };
  return {
    factsStated: `${total("stated")}/${total("facts")}`,
    sourcesCited: `${total("cited")}/${total("sources")}`,
  };
}

export function summarize(rows: readonly Row[], timeouts: readonly Timeout[] = []) {
  return conditions.map((condition) => {
    const group = rows.filter((row) => row.condition === condition);
    const strong = (
      dimension: "discovery" | "support" | "accuracy" | "usefulness" | "significance",
    ) => group.filter((row) => row[dimension] === "strong").length;
    return {
      condition,
      answers: group.length,
      timedOut: timeouts.filter((entry) => entry.condition === condition).length,
      discovery: strong("discovery"),
      accuracy: strong("accuracy"),
      support: strong("support"),
      significance: strong("significance"),
      usefulness: strong("usefulness"),
      preferred: group.filter((row) => row.preferred).length,
      ...checklistTotals(group),
      uncited: group.filter((row) => !row.valid).length,
      unknown: group.filter((row) => row.unknown.length).length,
      tools: group.reduce((n, row) => n + row.tools, 0),
      meanSeconds: Math.round(mean(group.map((row) => row.elapsedMs)) / 100) / 10,
      meanInput: Math.round(mean(group.map((row) => row.input_tokens))),
      meanOutput: Math.round(mean(group.map((row) => row.output_tokens))),
    };
  });
}

function readCase(dir: string, name: string) {
  const load = (part: string): unknown =>
    JSON.parse(readFileSync(join(dir, `${name}-${part}.json`), "utf8"));
  const packet = load("blind");
  if (!Schema.is(blindPacket)(packet)) throw new Error("Invalid packet.");
  const key = load("key");
  const { timeouts } = Schema.decodeUnknownSync(mapping)(key);
  return { id: packet.id, rows: assess(packet, key, load("review")), timeouts };
}

export function readSuite(dir: string) {
  const manifest: unknown = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
  const { repeats } = Schema.decodeUnknownSync(
    Schema.Struct({ repeats: Schema.Literals([1, 2, 3]) }),
  )(manifest);
  const seen = new Set<string>();
  const results = cases.map((c) => {
    const { id, rows, timeouts } = readCase(dir, c.id);
    if (rows.length + timeouts.length !== repeats * conditions.length)
      throw new Error(`Incorrect number of repetitions for ${c.id}`);
    if (seen.has(id)) throw new Error(`Duplicate packet for ${c.id}`);
    seen.add(id);
    return { rows, timeouts };
  });
  return {
    rows: results.flatMap((result) => result.rows),
    timeouts: results.flatMap((result) => result.timeouts),
  };
}

function detail(rows: Row[], timeouts: readonly Timeout[]) {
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
  const checked = rows.flatMap(({ label, condition, checklist }) =>
    checklist
      ? [
          {
            label,
            condition,
            factsStated: `${checklist.stated}/${checklist.facts}`,
            sourcesCited: `${checklist.cited}/${checklist.sources}`,
            missed: checklist.missed.join("; "),
          },
        ]
      : [],
  );
  if (checked.length) {
    console.log(
      "Checklist facts stated and Sources cited. A stated value is not proof of a correct claim.",
    );
    console.table(checked);
  }
  if (timeouts.length) {
    console.log("Trials that reached the time limit without an answer.");
    console.table(timeouts);
  }
}

if (import.meta.main) {
  const [dir, name] = process.argv.slice(2);
  if (!dir || !name || (name !== "--all" && !cases.some((c) => c.id === name)))
    throw new Error("Usage: node evals/investigation/report.ts <run-directory> <case|--all>");
  if (name === "--all") {
    const { rows, timeouts } = readSuite(dir);
    console.log("Strong judgments by dimension. Preferences include ties.");
    console.table(summarize(rows, timeouts));
  } else {
    const { rows, timeouts } = readCase(dir, name);
    detail(rows, timeouts);
  }
}
