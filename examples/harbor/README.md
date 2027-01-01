# Harbor

Harbor is an example project management system. Agents use its [MCP server](server/README.md) to [plan a development cycle](scenarios/cycle-planning.md), and Friction finds out what that was like. Harbor only performs the Runs. Friction imports them as sessions, and analyzes and compares them like any others.

## Run it

Set `FRICTION_ANTHROPIC_API_KEY`. If you use [fnox](../../docs/engineering/development.md#use-a-local-secret-across-worktrees), prefix the command with `fnox exec --`. From the repository root:

```sh
vp run investigate --live
```

Add `--five` for five independent Runs. Every Run uses **paid Anthropic requests**. The bundled Scenario is synthetic.

Each finished Run is saved as a transcript in the form of a Codex session. If a later Run fails, the finished ones are still there to import. The command ends by printing how to import them into a Workspace of their own. Then [analyze them](../../README.md#try-the-local-app) as you would your own. `records.json` beside the transcripts also keeps what Harbor held before and after each Run. That stays out of the sessions, as it would with a real system.

To see what a change to Harbor does, import the Runs from before it, analyze them, then import the Runs from after it into the same Workspace and choose **Check a change** on a Finding. Keep the Scenario, the model and the limits the same. Friction doesn't know the conditions a session ran under, so it can't warn you about a difference.

## The saved Runs

[`records/`](records/) holds five Investigations of five Runs each, all of the same Scenario. Friction's [evaluation on Harbor](../../evals/harbor/README.md) uses them.

| Investigation                             | What Harbor returned                                                                | Actor                          |
| ----------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------ |
| [`baseline`](records/baseline.json)       | The original estimate of each issue                                                 | A coding agent                 |
| [`changed`](records/changed.json)         | The remaining work (`remainingEstimate`) too                                        | A coding agent                 |
| [`total-only`](records/total-only/)       | Also the draft's total remaining points                                             | Claude Haiku 4.5 in our runner |
| [`itemized`](records/itemized/)           | Also the ID, title and remaining estimate of every saved issue when a draft changes | Claude Haiku 4.5 in our runner |
| [`project-count`](records/project-count/) | Also how many unfinished issues belong to no project                                | Claude Haiku 4.5 in our runner |

The last three predate our logging of requests to the model, so we can't verify that they were identical. We replaced the provider's Action IDs and removed token usage.
