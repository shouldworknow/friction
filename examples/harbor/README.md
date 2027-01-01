# Harbor

Harbor is an example project management system. Agents use its [MCP server](server/README.md) to [plan a development cycle](scenarios/cycle-planning.md), and Friction finds out what that was like. Harbor only performs the Runs. Friction imports them as sessions, and analyzes and compares them like any others.

## Try it with saved Runs

This is free. Start [Friction](../../README.md#try-the-local-app), and from the repository root turn five [saved Runs](#the-saved-runs) into sessions:

```sh
vp run investigate --saved baseline
```

It prints the commands that import the sessions into a Workspace of their own and analyze them. Run them one at a time. Each import lets you review the Records and waits for you to type `save`. The analysis uses the allowance of your Codex account, or of Claude Code if you replace `--codex` with `--claude`.

To see what a change to Harbor did, add the Runs from after it to the same Workspace. Then open a Finding in the browser and choose **Check a change**.

```sh
vp run investigate --saved changed --workspace <name>
```

## Perform new Runs

Set `FRICTION_ANTHROPIC_API_KEY`. If you use [fnox](../../docs/engineering/development.md#use-a-local-secret-across-worktrees), prefix the command with `fnox exec --`.

```sh
vp run investigate --live
```

Add `--five` for five independent Runs. Every Run uses **paid Anthropic requests**. The bundled Scenario is synthetic.

If a later Run fails, you can still import the finished ones. `records.json` beside the sessions also keeps what Harbor held before and after each Run. That stays out of the sessions, as it would with a real system, so look there to check a handoff against the draft that was saved.

Before you compare, make sure that both sides used the same Scenario, model and limits. Friction doesn't know the conditions a session ran under, so it can't warn you about a difference.

## The saved Runs

[`records/`](records/) holds five Investigations of five Runs each, all of the same Scenario. Friction's [evaluation on Harbor](../../evals/harbor/README.md) uses them.

| Investigation                                 | What Harbor returned                                                                | Actor                          |
| --------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------ |
| [`baseline`](records/baseline.json)           | The original estimate of each issue                                                 | A coding agent                 |
| [`changed`](records/changed.json)             | The remaining work (`remainingEstimate`) too                                        | A coding agent                 |
| [`total-only`](records/total-only.json)       | Also the draft's total remaining points                                             | Claude Haiku 4.5 in our runner |
| [`itemized`](records/itemized.json)           | Also the ID, title and remaining estimate of every saved issue when a draft changes | Claude Haiku 4.5 in our runner |
| [`project-count`](records/project-count.json) | Also how many unfinished issues belong to no project                                | Claude Haiku 4.5 in our runner |

The last three predate our logging of requests to the model, so we can't verify that they were identical. We replaced the provider's Action IDs and removed token usage. These Runs don't say when they happened either, so Friction can't tell which came first. Choose the sessions yourself when you check a change with them.
