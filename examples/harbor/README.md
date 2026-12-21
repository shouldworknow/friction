# Harbor

Harbor is an example project management system. An agent uses its [MCP server](server/README.md) to [plan a development cycle](scenarios/cycle-planning.md). You can explore the saved Runs below or start a fresh Run with the server.

From the repository root, [set up the checkout](../../docs/development.md#set-up-a-checkout), then run `vp run analyze` and open the printed file URL. This validates and displays a [saved Analysis](analysis/sample.json) offline. It needs no model account or running Harbor server.

Each invocation writes `analysis.json` and a standalone `report.html` in a new directory under `examples/harbor/output/`. Findings appear in the analyst’s order. Expand Evidence under a Claim to inspect its sources. A citation to a tool call also shows the response the actor received.

## What the Records cover

The [fixture](records/baseline.json) captures five independent Runs of the cycle planning Scenario **before Harbor exposed remaining estimates**. All five agents received the same task. The [Investigation Goal](analysis/harbor.ts) was to understand how well Harbor helped them prepare a plan a manager could review and approve.

The 229 Records include 173 tool calls matched to client events and original responses, agent messages and follow-up reflections. Identical responses share an ID. The task, follow-up question, interface and identical before and after snapshots are stored once. The snapshots come from a separate observer. Agents could only see what the interface returned during their Run.

For example, compare `R4.PLAN` with `R4.REF`. The handoff explained the assumption about counting full estimates, while the reflection also described how the uncertainty affected confidence. The saved example is a curated Codex Analysis. We added six citations to make the arithmetic count and customer commitment coverage checkable across all five Runs. The prose is unchanged.

## Generate a fresh Analysis

Run `vp run analyze --codex` with a signed-in Codex CLI on your PATH. This uses the account’s allowance and sends the analyst instructions and the Records it reads to the model. The adapter was tested with Codex CLI 0.171.0 on macOS and uses the CLI default model with user configuration ignored.

Friction starts a fresh, ephemeral session outside the repository. The working directory starts with `records.json` and the output schema. The [brief](../../capabilities/analysis/analyst-prompt.ts) allows local computations and directs the analyst to use only these Records. Earlier Findings and review criteria stay out of the input. Results can vary.

Use this prototype only with trusted synthetic data. Read-only mode restricts writes but allows reads outside the temporary directory. Friction buffers up to 16 MiB per output stream and sends a termination signal to the process it launches after six minutes. If `codex` is a launcher, child processes can continue past this limit. Friction removes the temporary workspace when the command ends.

Successful generation also saves `trace.json` with instructions, elapsed time, commands, outputs and usage events. `elapsedMs` covers workspace setup, Codex execution, cleanup and validation. Keep traces private.

## Compare Experiences before and after the Change

Run `vp run compare` and open the printed file URL to explore the [saved Comparison](analysis/comparison.sample.json) offline. All ten agents reported 29 of 30 points. **Check the calculation** shows where the estimates come from. Compare `C.R5.PLAN` with `C.R5.REF` to see which part of the calculation reached the manager.

The two Investigations used the same task and agent configuration. Each had five independent Runs. Run numbers are local to each group.

- `B.` identifies the [Baseline](records/baseline.json) on Harbor revision `5760344` (229 Records, 173 calls).
- `C.` identifies the [Runs after the Change](records/changed.json) on revision `fbda0c1` (232 Records, 175 calls). Harbor added remaining estimates and explained both estimates in the issue tools. The fixture preserves the historical interface, including the earlier wording of `create_cycle`.

The saved example is a curated Codex Comparison. We revised the prose, added citations and checked exceptions against the call history. Expand Evidence under the lookup counts. Friction computes each Run’s totals, repeats and omissions from the full history and shows how many lookups the Claim cites. A missing citation alone cannot establish that an agent skipped an issue.

Run `vp run compare --codex` to generate a fresh Comparison from the same 461 Records. The [brief](analysis/comparison.ts) includes the Change and intended effect. The analyst receives no previous Findings or Evaluation criteria. The same account usage, trace handling and limitations as `vp run analyze --codex` apply. Neither command reruns Harbor.

To assess the Findings, use the [Analysis Evaluation](../../evals/analysis/README.md) for the Baseline or the [Comparison cases](../../evals/comparison/README.md) for both Investigations.

## Checks

Run `vp test run capabilities/analysis examples/harbor evals` for offline tests. They use a local stand-in for the Codex executable.

Friction checks the shape of the result and that every citation resolves. Each Finding must have at least one Claim and each Claim must cite at least one Record. An Analysis can return no Findings. Read the cited material to judge whether it supports a statement, especially when a count or omission requires checking several Runs.
