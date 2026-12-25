# Evaluate an Investigation

How well does a coding agent answer a developer’s question given different ways to inspect the same evidence? Each [case](cases/cases.ts) contains synthetic Codex sessions, one question and separate reviewer expectations. Four fresh processes of one investigator, Codex or Claude Code, answer in parallel.

| Condition  | How the investigator gets the same masked Records                                                                                          |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| transcript | Full Records inline, including references and timing                                                                                       |
| files      | One JSONL file per Source in a temporary directory, with read-only shell and search tools                                                  |
| mcp        | Friction’s read-only `list_sources` and `read_records` tools                                                                               |
| skill      | The same MCP tools with the bundled [Investigation skill](../../interfaces/skills/friction-investigate/SKILL.md) prepended to the question |

Use files as the baseline for a coding agent that can search saved sessions. The transcript condition measures what happens when the agent can see everything at once. MCP alone helps isolate the contribution of the skill. All four benefit from Friction’s import, masking, Action and Feedback pairing, and stable references. This comparison excludes skill discovery, installation and the cost of preparing evidence.

Eight controlled cases include an exception across five Sources, a misleading success report, a later correction and a case where restraint is appropriate. For example, in `confidently-wrong` the receipt records 23 assignments and one pending approval. The agent reported all 24 assigned. The Records establish a misleading report. Whether the user missed the handoff remains unknown.

Three [populations](cases/populations.ts) of forty Sources each ask for what one reading rarely gets right. One hides three misleading reports among routine sessions and six harmless failures. One needs exact counts of sessions per route and of the calls a shorter route would have saved. One asks whether a warning changed the outcome when some agents had already acted before it arrived. Each population carries a checklist of the values and Sources a complete answer names. Its [tests](cases/populations.test.ts) derive the same counts from the transcripts alone.

## Run the cases

```sh
vp test run evals/investigation
node evals/investigation/cli.ts
```

Run from the repository root after [setup](../../docs/engineering/development.md). Both commands work without model calls. The CLI starts a disposable local Friction instance per case, imports synthetic Codex sessions, grants read access and retrieves all pages through MCP. It stops if any Source is missing or a full Record needs a continuation. Each case must fit in the transcript condition's context.

Live runs spend the investigator’s allowance. Start with one group of four, or run all eleven cases three times for 132 answers. Each trial has two minutes unless you pass `--limit <seconds>`. Use one limit for every trial you compare. A trial that reaches the limit is saved as a timeout and counts against its condition. Any other failure stops subsequent groups and keeps completed answers in the printed directory.

```sh
node evals/investigation/cli.ts --case hidden-counterexample --live 1
node evals/investigation/cli.ts --live 3
node evals/investigation/cli.ts --case hidden-counterexample --live 1 --investigator claude
node evals/investigation/cli.ts --case count-across-sessions --live 2 --limit 300
```

Codex investigates unless you pass `--investigator claude`. Use a signed-in CLI with the configured model and flags for [Codex](investigators/codex.ts) or [Claude Code](investigators/claude.ts). Compare conditions within one investigator. Answers from different investigators also differ in model, system prompt and tools.

Use a clean profile for controlled comparisons. Only the files condition enables the shell. Only MCP conditions receive a temporary grant. The Codex runner disables user configuration, memories, apps, plugins, web search and delegation. The Claude runner ignores settings files, skills and other MCP servers and offers only the tools of its condition. Either shell can still read other files on the machine.

Both investigators run the files condition’s shell in a read-only sandbox, so it can count and filter with any command. Claude Code’s also blocks the network and hides this repository, which holds the reviewer expectations. It is built into macOS and needs `bubblewrap` and `socat` on Linux. Without a working sandbox, the Claude files trial fails instead of running unconfined. Each trial gets its own temporary directory, the one place its shell can write, so trials cannot read each other’s scripts. Use an isolated environment without unrelated files, project guidance or private data. Keep answer keys, previous results and rubrics outside the investigator’s context. Use only the bundled synthetic cases.

Keep the output directory private. Record the Git revision, any local changes and the reviewer settings. The runner saves the run manifest (investigator, model, version, conditions, repeats, time limit, cases and start time), masked Records, skill, expectations, answers, commands or MCP arguments and usage. It discards raw command outputs and raw event logs. Check for unexpected commands, failed lookups and missing evidence before interpreting a trial. One shell command can examine all sessions. The number of tool calls alone is a poor measure of effort.

## Review a group

Set `dir` to the printed directory. Prepare each case once. This shuffles the answers within each repetition and saves a separate key. A trial that timed out has no answer to review, so the key lists it instead.

```sh
case_id=hidden-counterexample
node evals/investigation/review/review.ts "$dir" "$case_id"
```

Give a reviewer **only** the printed `-blind.json` packet and the response format below. The reviewer should have no access to the run directory. The answers can still hint at how they were produced. Save the reply as `$dir/$case_id-review.json`.

> Follow the packet rubric. Return JSON with the packet's `id`, a `judgments` array with one entry per answer, and a `preferences` array with one entry per numbered group.
>
> Each judgment needs `label`, `discovery`, `accuracy`, `support`, `significance`, `usefulness`, `excerpt`, `evidence` and `reason`. Use `strong`, `partial` or `missed` for each dimension. Copy a short exact excerpt from the answer. Give an array of supporting or contrary Record references. Short positions like `R2` work for a single Source.
>
> Each preference needs the numeric `group`, an array of preferred `labels` from that group and a `reason`. List all tied choices or use an empty array for neither.

```sh
node evals/investigation/review/report.ts "$dir" "$case_id"
# After reviewing all eleven cases
node evals/investigation/review/report.ts "$dir" --all
```

The report checks packet identity, labels, excerpts and references. It counts distinct explicit `src_….R1` references per answer. Shorthand and intermediate Records in ranges require judgment. For a population it also shows how many checklist facts each answer states and how many checklist Sources it cites through a complete reference. This screens for omissions. An answer can state a value and still attach it to the wrong claim, so read the reviewer’s judgment beside it. Inspect the saved calls for failed retrievals and compare the answers with the Records. Counts of strong judgments, preferences, timings and token usage answer different questions. Input totals include cached tokens. For Claude they also include tokens written to the cache.

Use these cases to catch regressions. Calibrate model judgments with developers, repeat disputed reviews and reserve unfamiliar sessions before tuning. A blind review of known cases cannot establish generalization.
