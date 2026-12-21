# Harbor

Harbor is an example project management system whose [MCP server](server/README.md) lets an agent [plan a development cycle](scenarios/cycle-planning.md).

From the repository root, [set up the checkout](../../docs/development.md#set-up-a-checkout), then run `vp run analyze` to validate and display a [saved Analysis](analysis/sample.json) offline, or `vp run compare` for a [saved Comparison](analysis/comparison.sample.json). Each command writes `analysis.json` and `report.html` into a new directory under `examples/harbor/output/` and prints the report URL.

## What the Records cover

The [Baseline fixture](records/baseline.json) captures five independent Runs on Harbor revision `5760344`, **before Harbor exposed remaining estimates**. Snapshots come from a separate observer; agents saw only what the interface returned. The saved Analysis is a curated Codex output with unchanged prose and six added citations; see the [Analysis Evaluation](../../evals/analysis/README.md) for what changed.

## Generate a fresh Analysis

Run `vp run analyze --codex` with a signed-in Codex CLI on your `PATH`. This uses your account’s allowance and sends the [brief](../../capabilities/analysis/analyst-prompt.ts) and Records to the model in an ephemeral session using the CLI default model with user configuration ignored (tested with Codex CLI 0.171.0 on macOS). Results can vary.

Use this prototype only with trusted synthetic data: read-only mode restricts writes but allows reads outside the temporary directory, and if `codex` is a launcher, child processes can outlive the timeout. Successful runs also save `trace.json` alongside the report; keep traces private.

## Compare Experiences before and after the Change

The [post-Change fixture](records/changed.json) captures five independent Runs on Harbor revision `fbda0c1`, after Harbor exposed remaining estimates (preserving the historical interface, including the earlier wording of `create_cycle`). Run numbers are local to each group (`B.` Baseline, `C.` after the Change). The saved Comparison is a curated Codex output.

Run `vp run compare --codex` to generate a fresh Comparison from both fixtures using the [comparison brief](analysis/comparison.ts). The same account usage, trace handling and limitations as `vp run analyze --codex` apply. Neither command reruns Harbor.

To assess the Findings, use the [Analysis Evaluation](../../evals/analysis/README.md) or the [Comparison cases](../../evals/comparison/README.md). Run `vp test run capabilities/analysis examples/harbor evals` for offline tests (using a local stand-in for `codex`).
