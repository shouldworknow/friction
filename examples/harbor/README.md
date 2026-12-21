# Harbor

Harbor is an example project management system. Friction investigates how agents use its [MCP server](server/README.md) to [plan a development cycle](scenarios/cycle-planning.md).

## Explore the saved reports

[Set up the checkout](../../docs/development.md#set-up-a-checkout), then run either command from the repository root. Both work offline and print a local report URL.

- `vp run analyze` generates a report from the [saved Analysis](analysis/sample.json) of five Runs.
- `vp run compare` generates a [Comparison](analysis/comparison.sample.json) report showing how plans changed when Harbor exposed remaining estimates.

### What the Records cover

The [Baseline](records/baseline.json) covers five independent Runs when Harbor returned only the original estimate (`estimate`) for each issue. The [post-Change Records](records/changed.json) cover five more Runs after Harbor began returning the remaining work (`remainingEstimate`) alongside the original estimate. Agents saw only what Harbor returned. An independent observer captured snapshots of the saved drafts.

Both reports use curated Codex results. The saved Analysis preserves the original prose and adds six citations.

## Run a live Investigation

Sign in to the Codex CLI and set `FRICTION_ANTHROPIC_API_KEY`. If you use [fnox](../../docs/development.md#use-a-local-secret-across-worktrees), prefix the command with `fnox exec --`.

Run `vp run investigate --live` for one Run. Add `--five` for five independent Runs and one Analysis. Both options use **paid Anthropic requests** and your Codex allowance. Use only the bundled synthetic Scenario.

Friction prints the Investigation directory at startup. If the command stops, check which step failed.

- **Run interrupted.** The directory retains partial Records. Starting another live Investigation incurs new charges.
- **Analysis failed after all Runs finished.** Run `vp run analyze --codex --investigation <directory>` to retry Analysis without paying for the Runs again. Use your own trusted output with the original `records.json` and `harbor.json` together.

## Generate a fresh Analysis

With a signed-in Codex CLI on your `PATH`, run `vp run analyze --codex` to analyze the Baseline again.

Codex sends Records to the model and uses your account’s allowance. Use only trusted synthetic data and keep traces private. Read-only mode permits reads outside the temporary directory. If `codex` is a launcher, child processes can outlive the timeout.

### Compare Experiences before and after the Change

Run `vp run compare --codex` to compare both saved Investigations without rerunning Harbor.

## Evaluate the Findings

In a live Investigation report, open **Check saved drafts** to compare each agent’s handoff with what Harbor saved. In a Comparison report, open **Check the calculation** to inspect the Records behind the draft totals.

Follow the [Analysis Evaluation](../../evals/analysis/README.md) or the [Comparison cases](../../evals/comparison/README.md) to check what the analyst discovered and whether the Evidence supports its Claims.
