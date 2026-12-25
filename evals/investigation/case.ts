// What a mechanical check can confirm beside the reviewer: whether an answer states a value and
// cites the sessions that matter. Sessions are positions in the case's transcripts.
type Checklist = {
  facts: readonly { label: string; anyOf: readonly string[] }[];
  sources: readonly { label: string; sessions: readonly number[] }[];
};

export type InvestigationCase = {
  id: string;
  question: string;
  transcripts: readonly string[];
  expectations: readonly string[];
  checklist?: Checklist;
};

export function resolveChecklist(checklist: Checklist, sourceIds: readonly string[]) {
  const sources = checklist.sources.map(({ label, sessions }) => ({
    label,
    sourceIds: sessions.map((position) => {
      const id = sourceIds[position];
      if (!id) throw new Error(`The checklist names session ${position}, which was not imported.`);
      return id;
    }),
  }));
  return { facts: checklist.facts, sources };
}
