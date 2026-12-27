# Harbor

Harbor is an example project management system. Friction investigates how agents use its [MCP server](server/README.md) to [plan a development cycle](scenarios/cycle-planning.md).

## Explore the saved reports

[Set up the checkout](../../docs/engineering/development.md#set-up-a-checkout), then run either command from the repository root. Both work offline and print a local report URL.

- `vp run analyze` generates a report from the [saved Analysis](analysis/sample.json) of five Runs.
- `vp run compare` generates a [Comparison](analysis/comparison.sample.json) report showing how plans changed when Harbor exposed remaining estimates.

### What the Records cover

The [Baseline](records/baseline.json) covers five independent Runs when Harbor returned only the original estimate (`estimate`) for each issue. The [post-Change Records](records/changed.json) cover five more Runs after Harbor began returning the remaining work (`remainingEstimate`) alongside the original estimate. Agents saw only what Harbor returned. An independent observer captured snapshots of the saved drafts.

Both reports use curated Codex results. The saved Analysis preserves the original prose and adds six citations.

## Run a live Investigation

Sign in to an [analyst](#generate-a-fresh-analysis) and set `FRICTION_ANTHROPIC_API_KEY`. If you use [fnox](../../docs/engineering/development.md#use-a-local-secret-across-worktrees), prefix the command with `fnox exec --`.

Run `vp run investigate --live` for one Run. Add `--five` for five independent Runs and one Analysis. Add `--claude` to analyze with Claude Code instead of Codex. Every live Investigation uses **paid Anthropic requests** and your analyst’s allowance. Use only the bundled synthetic Scenario.

Friction prints the Investigation directory at startup. If the command stops, check which step failed.

- **Run interrupted.** The directory retains partial Records. Starting another live Investigation incurs new charges.
- **Analysis failed after all Runs finished.** Run the printed `vp run analyze` command to retry Analysis without paying for the Runs again. Use your own trusted output with the original `records.json` and `harbor.json` together.

## Generate a fresh Analysis

Run `vp run analyze` with an analyst to analyze the Baseline again. The analyst must be on your `PATH` and signed in.

- **`--codex`** uses Codex CLI with GPT-6.2 Sol. Its read-only mode permits reads outside the temporary directory.
- **`--claude`** uses Claude Code with Claude Sonnet 5.6. Its shell runs in a sandbox that blocks the network, hides this repository and permits writes only to its own temporary files. It can still read other files on your computer. The sandbox is built into macOS. On Linux, install `bubblewrap` and `socat`, or the Analysis fails.

An Analysis takes two sessions. The analyst drafts it, then a second session checks each Claim against the Records and corrects or narrows what they don’t support. Only the checked Analysis must be valid, so the check can repair a draft that cites a Record that doesn’t exist. The trace keeps the draft.

Either analyst sends Records to its model and uses your account’s allowance. Use only trusted synthetic data and keep traces private. If you stop an Analysis with Ctrl-C, its copy of the Records stays in your temporary directory.

### Compare Experiences before and after the Change

Run `vp run compare` with `--codex` or `--claude` to compare both saved Investigations without rerunning Harbor.

To compare two completed live Investigations, use the directories printed by `vp run investigate --live` before and after your Change. Keep each directory’s original `records.json` and `harbor.json` together. Set `before` and `after` to those paths. For example, if you added draft totals to Harbor, run

```sh
vp run compare --codex --baseline "$before" --after "$after" \
  --change "Return the remaining workload with each draft" \
  --intent "Make capacity easier to verify" \
  --finding "Agents added up the estimates by hand"
```

Only the Change description is required alongside the directories. Supply the intended effect and motivating Finding in your own words if useful. Friction sends this context and both sets of Records to the analyst for a single Analysis. It does not rerun actors or read earlier Analyses.

The report flags differences in Run counts, instructions, model, limits, starting state, advertised interface and initial request settings. Check whether they could explain the results. The assessment can be inconclusive. Each assessment Claim cites both Investigations. When warranted, a Recommendation follows it. Open **Baseline** or **After the Change** to inspect individual Runs. Citations use `B.` and `C.` respectively. Open a cited turn or reflection to inspect its recorded request settings when available.

To trace a Comparison back to its inputs, match the SHA-256 hashes in `comparison.json` beside the report to each Investigation’s `harbor.json`. This local file also preserves the Change and any context you supplied.

## Evaluate the Findings

In a live Investigation report, open **Check saved drafts** to compare each agent’s handoff with what Harbor saved. In the saved example Comparison, open **Check the calculation** to inspect the Records behind the draft totals.

Follow the [Analysis Evaluation](../../evals/analysis/README.md) or the [Comparison cases](../../evals/comparison/README.md) to check what the analyst discovered and whether the Evidence supports its Claims.
