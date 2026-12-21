# Analyze the original Harbor Runs

From the repository root, [set up the checkout](../../docs/development.md#set-up-a-checkout), then run `vp run analyze` and open the printed file URL. This validates and displays a [saved Analysis](sample.json) offline. It needs no model account or running Harbor server.

Each invocation writes `analysis.json` and a standalone `report.html` in a new directory under `tools/harbor-analysis/output/`. Findings appear in the analyst’s order. Expand Evidence under a Claim to inspect its sources. A citation to a tool call also shows the response the actor received.

## What the Records cover

The [fixture](harbor.json) captures five independent Runs of the cycle planning Scenario **before Harbor exposed remaining estimates**. All five agents received the same task. The [Investigation Goal](harbor.ts) was to understand how well Harbor helped them prepare a plan a manager could review and approve.

The 229 Records include 173 tool calls matched to client events and original responses, agent messages and follow-up reflections. Identical responses share an ID. The task, follow-up question, interface and identical before and after snapshots are stored once. The snapshots come from a separate observer. Agents could only see what the interface returned during their Run.

For example, compare `R4.PLAN` with `R4.REF`. The handoff explained the assumption about counting full estimates, while the reflection also described how the uncertainty affected confidence. The saved example is a curated Codex Analysis. We added six citations to make the arithmetic count and customer commitment coverage checkable across all five Runs. The prose is unchanged.

## Generate a fresh Analysis

Run `vp run analyze --codex` with a signed-in Codex CLI on your PATH. This uses the account’s allowance and sends the analyst instructions and the Records it reads to the model. The adapter was tested with Codex CLI 0.171.0 on macOS and uses the CLI default model with user configuration ignored.

Friction starts a fresh, ephemeral session outside the repository. The working directory starts with `records.json` and the output schema. The [brief](../../capabilities/analysis/analyst-prompt.ts) allows local computations and directs the analyst to use only these Records. Earlier Findings and review criteria stay out of the input. Results can vary.

Use this prototype only with trusted synthetic data. Read-only mode restricts writes but allows reads outside the temporary directory. Friction buffers up to 16 MiB per output stream and sends a termination signal to the process it launches after six minutes. If `codex` is a launcher, child processes can continue past this limit. Friction removes the temporary workspace when the command ends.

Successful generation also saves `trace.json` with instructions, elapsed time, commands, outputs and usage events. `elapsedMs` covers workspace setup, Codex execution, cleanup and validation. Keep traces private.

## Evaluate an Analysis

Run `vp run evaluate` to replay three [saved reviews](evaluation/cases/) offline. Each reviewer saw one anonymous candidate, the Goal, the same Records and the [rubric](evaluation/criteria.ts). The report shows the reviewer's reasons, source Records and candidate excerpts. `F2` means the second Finding's title and `F2.C1` its first Claim.

Compare **Original** (the archived Codex Analysis) with **Curated** (the sample above). Both reviews credit the same five discoveries and extract the same counts. Read Evidence support for F1.C1 and F2.C1 to see what the six added citations establish. **Sonnet 4.6** is another archived Analysis that spots the Project filter risk but overstates the need to read every issue. These cases exercise known issues on one Scenario. They cannot establish a model ranking or generalization to other Scenarios.

The reference counts include repeated detail calls, use distinct issues to check exhaustive coverage and sum estimates for in-progress issues in the draft. The manual arithmetic reference uses reviewed reflections. Runs 1, 2, 3 and 5 explicitly report doing the arithmetic. Run 4 mentions verification. Only explicit numbers are compared. “All five” counts and “every Run” stays unstated.

### Review a new candidate

1. From the repository root, substitute the path to the generated `analysis.json` in `node tools/harbor-analysis/evaluation/cli.ts --prompt analysis.json > packet.txt`. Calling Node directly keeps the task runner's banner and filename out of the packet.
2. Give only `packet.txt` to a fresh agent. Ask it to follow the enclosed instructions and save its JSON as `review.json`. Keep the rubric and reviews out of the analyst's context.
3. Run `vp run evaluate analysis.json review.json`. Request a fresh review if the candidate, instructions, Goal or Records change.

Friction checks the packet ID, Record references and exact quotes for positive discoveries and reported counts. It checks that each extracted number occurs in its quote (digits or words from zero through ten). Reviewers can still misinterpret a quote or overlook a counterexample. Inspect the excerpts and Records before acting on a judgment.

## Checks

Run `vp test run capabilities/analysis tools/harbor-analysis` for offline tests. They use a local stand-in for the Codex executable.

Friction checks the shape of the result and that every citation resolves. Each Finding must have at least one Claim and each Claim must cite at least one Record. An Analysis can return no Findings. Read the cited material to judge whether it supports a statement, especially when a count or omission requires checking several Runs.
