# Analyze and compare Harbor Runs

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

## Compare Experiences before and after the Change

Run `vp run compare` and open the printed file URL to explore the [saved Comparison](comparison.sample.json) offline. All ten agents reported 29 of 30 points. **Check the calculation** shows where the estimates come from. Compare `C.R5.PLAN` with `C.R5.REF` to see which part of the calculation reached the manager.

The two Investigations used the same task and agent configuration. Each had five independent Runs. Run numbers are local to each group.

- `B.` identifies the [Baseline](harbor.json) on Harbor revision `5760344` (229 Records, 173 calls).
- `C.` identifies the [Runs after the Change](harbor-changed.json) on revision `fbda0c1` (232 Records, 175 calls). Harbor added remaining estimates and explained both estimates in the issue tools. The fixture preserves the historical interface, including the earlier wording of `create_cycle`.

The saved example is a curated Codex Comparison. We revised the prose, added citations and checked exceptions against the call history. Expand Evidence under the lookup counts. Friction computes each Run’s totals, repeats and omissions from the full history and shows how many lookups the Claim cites. A missing citation alone cannot establish that an agent skipped an issue.

Run `vp run compare --codex` to generate a fresh Comparison from the same 461 Records. The [brief](comparison.ts) includes the Change and intended effect. The analyst receives no previous Findings or Evaluation criteria. The same account usage, trace handling and limitations as `vp run analyze --codex` apply. Neither command reruns Harbor.

Use the [Comparison cases](evaluation/comparison.md) to review new results. The automated Evaluation below covers Analyses of the five Baseline Runs only.

## Evaluate an Analysis

Run `vp run evaluate` to compare three [saved reviews](evaluation/cases/) offline. A separate Codex agent reviewed each anonymous Analysis against the same Goal, Records and [rubric](evaluation/criteria.ts). The names identify the Analyses. The reviewers’ judgments are advisory.

**Original** and **Curated** use identical prose and cite the same 81 distinct Records. Curated adds six citations where a reader needs them. In the first Finding’s first Claim (`F1.C1`), the fifth reflection lets a reader check that exactly four actors reported doing the arithmetic themselves. Run 4 mentions verification without saying how. In `F2.C1`, five assignment calls tie the shared response `D35` to each Run that saved both promised CSV fixes.

**Sonnet 4.6** cites every reflection but overstates how many explicitly report manual arithmetic. Coverage measures which Records a Claim cites. Read the excerpts and reasons to decide what those Records establish.

### Review a new candidate

1. From the repository root, substitute the path to the generated `analysis.json` in `node tools/harbor-analysis/evaluation/cli.ts --prompt analysis.json > packet.txt`. Calling Node directly keeps the task runner’s banner and filename out of the packet.
2. Give only `packet.txt` to a fresh reviewer and ask it to save its answer as `review.json`. Record the reviewer and settings separately. Keep the rubric and reviews out of the analyst’s context.
3. Run `vp run evaluate --against curated analysis.json review.json`. You can also choose `original` or `sonnet`, or omit `--against curated` for a single report. Request a fresh review if the candidate, instructions, Goal or Records change.

Friction compares citations wherever the same Claim statement appears exactly once in each Analysis, even if it moved. It skips repeated or changed wording. For a fresh Analysis with no exact matches, start with what the reviewers found important and compare the excerpts directly.

The two coverage checks follow the Claims reviewers selected about manual arithmetic and saved fixes. Friction checks the reported gaps against those Claims’ own citations. A Record missing from a Claim may appear elsewhere, including in the reviewer’s Evidence.

The numeric comparisons use reviewer-selected excerpts. Friction checks that the quoted number appears, but a reviewer could mistake eight points of CSV fixes for eight points of work underway. Only explicit counts are compared. “All five” counts. “Every Run” implies a number. “Not extracted” means the reviewer supplied no number. The reference includes repeated calls in the total, uses distinct issues for exhaustive retrieval, sums estimates for in-progress issues in the draft and uses reviewed reflections for manual arithmetic.

Repeat a review when a decision depends on a disputed judgment. This familiar Scenario can reveal regressions in these cases. It cannot establish a model ranking or how well a change generalizes.

## Checks

Run `vp test run capabilities/analysis tools/harbor-analysis` for offline tests. They use a local stand-in for the Codex executable.

Friction checks the shape of the result and that every citation resolves. Each Finding must have at least one Claim and each Claim must cite at least one Record. An Analysis can return no Findings. Read the cited material to judge whether it supports a statement, especially when a count or omission requires checking several Runs.
