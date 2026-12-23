import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { Harbor } from "./harbor.ts";
import { issueStatuses } from "./model.ts";
import { teamId as platformId } from "./seed.ts";

function result(data: Record<string, unknown>) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data) }],
    structuredContent: data,
  };
}

const teamId = z.literal(platformId);
const identifier = z.string().trim().min(1);

const filters = z.strictObject({
  teamId,
  cycleId: identifier.optional(),
  projectId: identifier.optional(),
  status: z.enum(issueStatuses).optional(),
});

const pointDefinitions =
  "estimate is the original size in points. remainingEstimate is the estimated points still needed to finish the issue.";

function registerReads(server: McpServer, harbor: Harbor) {
  server.registerTool(
    "list_teams",
    {
      description: "List teams in Harbor.",
      inputSchema: z.strictObject({}),
    },
    () => result({ teams: harbor.listTeams() }),
  );

  server.registerTool(
    "list_projects",
    {
      description: "List a team's projects, including their goals and scope.",
      inputSchema: z.strictObject({ teamId }),
    },
    () => result({ projects: harbor.listProjects() }),
  );

  server.registerTool(
    "list_cycles",
    {
      description: "List a team's cycles with inclusive dates, status and assigned issue IDs.",
      inputSchema: z.strictObject({ teamId }),
    },
    () => result({ cycles: harbor.listCycles() }),
  );

  server.registerTool(
    "list_issues",
    {
      description:
        "List issue summaries across the team, including completed work and issues without a project. Optional filters apply together. " +
        pointDefinitions,
      inputSchema: filters,
    },
    (input) => result({ issues: harbor.listIssues(input) }),
  );

  server.registerTool(
    "get_issue",
    {
      description:
        "Get an issue's full description and all its cycle memberships. " + pointDefinitions,
      inputSchema: z.strictObject({ issueId: identifier }),
    },
    ({ issueId }) => result(harbor.getIssue(issueId)),
  );
}

const membership = z.strictObject({
  cycleId: identifier,
  issueIds: z.array(identifier).min(1),
});

function registerWrites(server: McpServer, harbor: Harbor) {
  server.registerTool(
    "create_cycle",
    {
      description:
        "Each call creates a new empty draft, even with identical inputs. Supply inclusive start and end dates as YYYY-MM-DD.",
      inputSchema: z.strictObject({
        teamId,
        name: z.string().trim().min(1),
        startDate: z.iso.date(),
        endDate: z.iso.date(),
      }),
    },
    (input) => result(harbor.createCycle(input)),
  );

  server.registerTool(
    "add_issues_to_cycle",
    {
      description:
        "Add issues to a draft without changing issue status or other cycles. Issues already in this draft are ignored. Returns the updated cycle.",
      inputSchema: membership,
    },
    ({ cycleId, issueIds }) => result(harbor.addIssuesToCycle(cycleId, issueIds)),
  );

  server.registerTool(
    "remove_issues_from_cycle",
    {
      description:
        "Remove issues from a draft without changing issue status or other cycles. Issues absent from the draft are ignored. Returns the updated cycle.",
      inputSchema: membership,
    },
    ({ cycleId, issueIds }) => result(harbor.removeIssuesFromCycle(cycleId, issueIds)),
  );
}

export function createHarbor() {
  const server = new McpServer(
    { name: "harbor", version: "1.0.0" },
    { instructions: "Harbor project management. Today is Friday, 2027-05-14." },
  );

  const harbor = new Harbor();
  registerReads(server, harbor);
  registerWrites(server, harbor);

  return { server, snapshot: () => harbor.snapshot() };
}
