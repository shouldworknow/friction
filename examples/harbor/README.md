# Harbor

Harbor is an example project management system whose [MCP server](server/README.md) lets an agent [plan a development cycle](scenarios/cycle-planning.md).

From the repository root, [set up the checkout](../../docs/development.md#set-up-a-checkout), then run `vp run analyze` to validate and display a [saved Analysis](analysis/sample.json) offline, or `vp run compare` for a [saved Comparison](analysis/comparison.sample.json). Each command writes `analysis.json` and `report.html` into a new directory under `examples/harbor/output/` and prints the report URL.

## Run a live Investigation

Sign in to the [Codex CLI](#generate-a-fresh-analysis) and set `FRICTION_ANTHROPIC_API_KEY` in your environment. If you use [fnox](../../docs/development.md#use-a-local-secret-across-worktrees), prefix the command with `fnox exec --`. Friction requires the dedicated key and stops before contacting Anthropic if it is missing or blank.

Run `vp run investigate --live` for one Run or `vp run investigate --live --five` for five independent Runs and one Analysis. Both commands use paid Anthropic requests and your Codex allowance. Use only the bundled synthetic Scenario.

Each Run starts a fresh Harbor server in memory. Claude Haiku 4.5 receives the planning request, server instructions, available tools and response text. After the handoff, Friction asks for a reflection with tools disabled. The Codex analyst also sees independent snapshots taken before and after each Run.

Open **Check saved drafts** in the report. Friction adds up the remaining estimates of the issues in each saved draft, even when the analyst makes no Claim about workload. Compare the handoff with the saved state. If they differ, open **Actions and Feedback** to see what the actor asked Harbor to change and what Harbor confirmed. The reflection shows what the actor said afterward.

Each Run allows five minutes for up to 40 planning turns and one reflection, with up to 2,048 output tokens per request. Friction checks cumulative usage after each response and interrupts the Run at 550,000 input or 32,000 output tokens. The last request can take usage past these thresholds.

### If the command stops

If collection finished but Analysis failed, retry with `vp run analyze --codex --investigation <directory>`, using the Investigation directory printed at startup. This uses your Codex allowance without contacting Anthropic or repeating any Runs. Each retry saves its report and trace in a new `analysis-*` subdirectory. Use only your own trusted Harbor output with the original `records.json` and `harbor.json` together.

If a Run is interrupted, the Investigation stops and retains partial Records. In `records.json`, look for the Run’s `INTERRUPTION` entry. A forced exit can leave a Run marked as running without a recorded reason. Starting another live Investigation incurs new charges.

Friction saves each Action before dispatch. An Action still marked `attempted` has an uncertain Outcome. A `blocked` Action never reached Harbor. For a `responded` Action, compare Harbor’s response with the Feedback sent to the actor.

## What the Records cover

The [Baseline fixture](records/baseline.json) captures five independent Runs on Harbor revision `5760344`, **before Harbor exposed remaining estimates**. Snapshots come from a separate observer; agents saw only what the interface returned. The saved Analysis is a curated Codex output with unchanged prose and six added citations; see the [Analysis Evaluation](../../evals/analysis/README.md) for what changed.

## Generate a fresh Analysis

Run `vp run analyze --codex` with a signed-in Codex CLI on your `PATH`. This uses your account’s allowance and sends the [brief](../../capabilities/analysis/analyst-prompt.ts) and Records to the model in an ephemeral session using the CLI default model with user configuration ignored (tested with Codex CLI 0.171.0 on macOS). Results can vary.

Use this prototype only with trusted synthetic data: read-only mode restricts writes but allows reads outside the temporary directory, and if `codex` is a launcher, child processes can outlive the timeout. Successful runs also save `trace.json` alongside the report; keep traces private.

## Compare Experiences before and after the Change

The [post-Change fixture](records/changed.json) captures five independent Runs on Harbor revision `fbda0c1`, after Harbor exposed remaining estimates (preserving the historical interface, including the earlier wording of `create_cycle`). Run numbers are local to each group (`B.` Baseline, `C.` after the Change). The saved Comparison is a curated Codex output.

Run `vp run compare --codex` to generate a fresh Comparison from both fixtures using the [comparison brief](analysis/comparison.ts). The same account usage, trace handling and limitations as `vp run analyze --codex` apply. Neither command reruns Harbor.

To assess the Findings, use the [Analysis Evaluation](../../evals/analysis/README.md) or the [Comparison cases](../../evals/comparison/README.md). Run `vp test run capabilities/analysis examples/harbor evals` for offline tests (using a local stand-in for `codex`).
