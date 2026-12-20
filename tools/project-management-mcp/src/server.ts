import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { cycles, issues, projects, statuses, team, type Cycle } from "./seed.ts";

function result(data: Record<string, unknown>) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data) }],
    structuredContent: structuredClone(data),
  };
}

function byId<T extends { id: string }>(records: readonly T[], id: string, kind: string) {
  const match = records.find((record) => record.id === id);
  if (!match) throw new Error(`Unknown ${kind}: ${id}`);
  return match;
}

const teamId = z.literal(team.id);
const identifier = z.string().trim().min(1);
const filters = z.strictObject({
  teamId,
  cycleId: identifier.optional(),
  projectId: identifier.optional(),
  status: z.enum(statuses).optional(),
});

function listIssues(plans: Cycle[], { cycleId, projectId, status }: z.infer<typeof filters>) {
  const cycle = cycleId && byId(plans, cycleId, "cycle");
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

const pointDefinitions =
  "estimate is the original size in points. remainingEstimate is the estimated points still needed to finish the issue.";

function registerReads(server: McpServer, plans: Cycle[]) {
  server.registerTool(
    "list_teams",
    {
      description: "List teams in Harbor.",
      inputSchema: z.strictObject({}),
    },
    () => result({ teams: [team] }),
  );
  server.registerTool(
    "list_projects",
    {
      description: "List a team's projects, including their goals and scope.",
      inputSchema: z.strictObject({ teamId }),
    },
    () => result({ projects }),
  );
  server.registerTool(
    "list_cycles",
    {
      description: "List a team's cycles with inclusive dates, status and assigned issue IDs.",
      inputSchema: z.strictObject({ teamId }),
    },
    () => result({ cycles: plans }),
  );
  server.registerTool(
    "list_issues",
    {
      description:
        "List issue summaries across the team, including completed work and issues without a project. Optional filters apply together. " +
        pointDefinitions,
      inputSchema: filters,
    },
    (input) => result({ issues: listIssues(plans, input) }),
  );
  server.registerTool(
    "get_issue",
    {
      description:
        "Get an issue's full description and all its cycle memberships. " + pointDefinitions,
      inputSchema: z.strictObject({ issueId: identifier }),
    },
    ({ issueId }) =>
      result({
        ...byId(issues, issueId, "issue"),
        cycleIds: plans
          .filter((cycle) => cycle.issueIds.includes(issueId))
          .map((cycle) => cycle.id),
      }),
  );
}

const membership = z.strictObject({
  cycleId: identifier,
  issueIds: z.array(identifier).min(1),
});

function editDraft(
  plans: Cycle[],
  { cycleId, issueIds }: z.infer<typeof membership>,
  action: "add" | "remove",
) {
  const draft = byId(plans, cycleId, "cycle");
  if (draft.status !== "draft")
    throw new Error(`${draft.name} is ${draft.status}. Only draft cycles can be edited.`);
  const members = new Set(draft.issueIds);
  for (const id of issueIds) {
    byId(issues, id, "issue");
    if (action === "add") members.add(id);
    else members.delete(id);
  }
  draft.issueIds = [...members];
  return result(draft);
}

function registerWrites(server: McpServer, plans: Cycle[]) {
  let nextCycleNumber = 14;
  server.registerTool(
    "create_cycle",
    {
      description:
        "Create an empty draft cycle. Supply inclusive start and end dates as YYYY-MM-DD.",
      inputSchema: z.strictObject({
        teamId,
        name: z.string().trim().min(1),
        startDate: z.iso.date(),
        endDate: z.iso.date(),
      }),
    },
    (input) => {
      if (input.startDate > input.endDate)
        throw new Error("The end date must be on or after the start date.");
      const draft: Cycle = {
        ...input,
        id: `cycle-${nextCycleNumber++}`,
        status: "draft",
        issueIds: [],
      };
      plans.push(draft);
      return result(draft);
    },
  );
  server.registerTool(
    "add_issues_to_cycle",
    {
      description:
        "Add issues to a draft without changing issue status or other cycles. Issues already in this draft are ignored. Returns the updated cycle.",
      inputSchema: membership,
    },
    (input) => editDraft(plans, input, "add"),
  );
  server.registerTool(
    "remove_issues_from_cycle",
    {
      description:
        "Remove issues from a draft without changing issue status or other cycles. Issues absent from the draft are ignored. Returns the updated cycle.",
      inputSchema: membership,
    },
    (input) => editDraft(plans, input, "remove"),
  );
}

export function createHarbor() {
  const server = new McpServer(
    { name: "harbor", version: "1.0.0" },
    { instructions: "Harbor project management. Today is Friday, 2027-05-14." },
  );
  const plans = structuredClone(cycles);
  registerReads(server, plans);
  registerWrites(server, plans);
  return { server, snapshot: () => structuredClone({ team, projects, cycles: plans, issues }) };
}
