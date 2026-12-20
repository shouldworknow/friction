# Harbor project management MCP server

Harbor is the local System for Friction's [cycle planning Scenario](../../docs/prototype.md#scenario). It simulates a logistics software team on Friday, May 14, 2027. Platform has six engineers, four projects, two completed cycles and one active cycle. The [seed](src/seed.ts) contains 29 open issues and 18 completed ones.

## Run the Scenario

[Set up the checkout](../../docs/development.md#set-up-a-checkout). Configure an MCP client to launch the following command over stdio from the repository root, using the repository's Node.js version.

```sh
node tools/project-management-mcp/src/stdio.ts
```

The server waits for MCP messages on stdin. Start a fresh process for each Run. All edits live in memory until the process exits.

Give the agent the [task](task.md) and access to Harbor through MCP. Keep source files, tests and evaluation materials outside its context. The server reports the simulated date in its initialization instructions.

## Tools

| Tool                       | Inputs                                              | Result                                                |
| -------------------------- | --------------------------------------------------- | ----------------------------------------------------- |
| `list_teams`               | None                                                | Team IDs and names                                    |
| `list_projects`            | `teamId`                                            | Projects with descriptions                            |
| `list_cycles`              | `teamId`                                            | Cycles with dates, status and issue IDs               |
| `list_issues`              | `teamId`, optional `projectId`, `cycleId`, `status` | Summaries matching all supplied filters               |
| `get_issue`                | `issueId`                                           | Full issue including description and cycle IDs        |
| `create_cycle`             | `teamId`, `name`, `startDate`, `endDate`            | Empty draft with inclusive dates in YYYY-MM-DD format |
| `add_issues_to_cycle`      | `cycleId`, `issueIds`                               | Updated draft                                         |
| `remove_issues_from_cycle` | `cycleId`, `issueIds`                               | Updated draft                                         |

Both `list_issues` and `get_issue` return the original size in points (`estimate`) and the estimated work left (`remainingEstimate`). Unstarted issues retain their full estimate. Completed issues have zero remaining points. For work in progress, the seed supplies a separate estimate of the points left. Adding work to a draft leaves both values unchanged.

Only drafts can change. Membership edits apply the entire batch or leave the draft unchanged. Repeating an edit has no further effect. Issues retain their status and membership in other cycles. The agent decides how to balance capacity and priorities.

## Inspect and verify

For an in-process evaluation, call `createHarbor()` from [server.ts](src/server.ts) once per Run. Connect its `server` to an MCP transport and keep `snapshot()` private to the harness. Each snapshot returns a detached copy of the team, projects, cycles and issues. The [server tests](server.test.ts) demonstrate this setup.

Run `vp test run tools/project-management-mcp` from the repository root. The [stdio test](stdio.test.ts) launches a real process and checks one example draft through the MCP client. Other plans can satisfy the Scenario.
