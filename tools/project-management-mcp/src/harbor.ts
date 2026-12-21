import type { Cycle, IssueStatus } from "./model.ts";
import { createState, firstDraftNumber } from "./seed.ts";

type IssueFilters = {
  cycleId?: string | undefined;
  projectId?: string | undefined;
  status?: IssueStatus | undefined;
};

function byId<T extends { id: string }>(records: readonly T[], id: string, kind: string) {
  const match = records.find((record) => record.id === id);
  if (!match) throw new Error(`Unknown ${kind}: ${id}`);
  return match;
}

export class Harbor {
  readonly #state = createState();
  #nextCycleNumber = firstDraftNumber;

  snapshot() {
    return structuredClone(this.#state);
  }

  listTeams() {
    return structuredClone([this.#state.team]);
  }

  listProjects() {
    return structuredClone(this.#state.projects);
  }

  listCycles() {
    return structuredClone(this.#state.cycles);
  }

  listIssues({ cycleId, projectId, status }: IssueFilters) {
    const { cycles, projects, issues } = this.#state;
    const cycle = cycleId && byId(cycles, cycleId, "cycle");
    if (projectId) byId(projects, projectId, "project");

    return issues
      .filter(
        (issue) =>
          (!cycle || cycle.issueIds.includes(issue.id)) &&
          (!projectId || issue.projectId === projectId) &&
          (!status || issue.status === status),
      )
      .map(({ description: _description, ...summary }) => summary);
  }

  getIssue(issueId: string) {
    const { cycles, issues } = this.#state;

    return {
      ...byId(issues, issueId, "issue"),
      cycleIds: cycles.filter((cycle) => cycle.issueIds.includes(issueId)).map((cycle) => cycle.id),
    };
  }

  createCycle(input: Pick<Cycle, "teamId" | "name" | "startDate" | "endDate">) {
    if (input.startDate > input.endDate)
      throw new Error("The end date must be on or after the start date.");

    const draft: Cycle = {
      ...input,
      id: `cycle-${this.#nextCycleNumber++}`,
      status: "draft",
      issueIds: [],
    };

    this.#state.cycles.push(draft);
    return structuredClone(draft);
  }

  addIssuesToCycle(cycleId: string, issueIds: readonly string[]) {
    return this.#editDraft(cycleId, "add", issueIds);
  }

  removeIssuesFromCycle(cycleId: string, issueIds: readonly string[]) {
    return this.#editDraft(cycleId, "remove", issueIds);
  }

  #editDraft(cycleId: string, action: "add" | "remove", issueIds: readonly string[]) {
    const { cycles, issues } = this.#state;
    const draft = byId(cycles, cycleId, "cycle");
    if (draft.status !== "draft")
      throw new Error(`${draft.name} is ${draft.status}. Only draft cycles can be edited.`);

    const members = new Set(draft.issueIds);
    for (const id of issueIds) {
      byId(issues, id, "issue");
      if (action === "add") members.add(id);
      else members.delete(id);
    }

    draft.issueIds = [...members];
    return structuredClone(draft);
  }
}
