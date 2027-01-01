import { Schema } from "effect";
import { runNumbers } from "./sessions.ts";

const readIssues = Schema.decodeUnknownSync(
  Schema.Struct({ issues: Schema.Array(Schema.JsonObject) }),
);
const readCycles = Schema.decodeUnknownSync(
  Schema.Struct({
    cycles: Schema.Array(
      Schema.Struct({ status: Schema.String, issueIds: Schema.Array(Schema.String) }),
    ),
  }),
);

/**
 * What the Records of an Investigation say about Harbor that its sessions don't: how it introduced
 * itself and its tools to the agents, every issue at the start, and the draft that each Run left.
 * The analyst never gets these, so only a reviewer may.
 */
export function savedWork(prefix: string, records: Schema.JsonObject) {
  // The oldest Investigations kept one snapshot, because every Run began and ended with the same state.
  const ofRun = (run: number, name: string) => records[`R${run}.${name}`] ?? records[name];
  const { issues } = readIssues(ofRun(1, "BEFORE"));
  const drafts = runNumbers.map((run) => {
    const { cycles } = readCycles(ofRun(run, "AFTER"));
    const saved = cycles.filter(({ status }) => status === "draft");
    return [`${prefix}R${run}`, saved.flatMap(({ issueIds }) => issueIds)] as const;
  });
  const shown = ofRun(1, "INTERFACE") ?? records["TOOLS"] ?? null;
  return { interface: shown, issues, drafts: Object.fromEntries(drafts) };
}
