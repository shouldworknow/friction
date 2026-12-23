export type Team = {
  readonly id: string;
  readonly name: string;
};

export type Project = {
  readonly id: string;
  readonly teamId: string;
  readonly name: string;
  readonly description: string;
};

export const issueStatuses = ["backlog", "todo", "in_progress", "done"] as const;
export type IssueStatus = (typeof issueStatuses)[number];

export type Issue = {
  readonly id: string;
  readonly teamId: string;
  readonly projectId: string | null;
  readonly status: IssueStatus;
  readonly priority: "low" | "medium" | "high" | "urgent";
  readonly estimate: number;
  readonly remainingEstimate: number;
  readonly title: string;
  readonly description: string;
};

export type Cycle = {
  id: string;
  teamId: string;
  name: string;
  startDate: string;
  endDate: string;
  status: "completed" | "active" | "draft";
  issueIds: string[];
};

export type HarborState = {
  readonly team: Team;
  readonly projects: readonly Project[];
  readonly issues: readonly Issue[];
  readonly cycles: Cycle[];
};
