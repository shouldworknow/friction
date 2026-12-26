# Evaluate a Harbor Analysis

This Evaluation covers the five [Baseline Runs](../../examples/harbor/README.md#what-the-records-cover). Use the [Comparison cases](../comparison/README.md) to review Findings across Investigations.

Run `vp run evaluate` to compare three [saved reviews](cases/) offline: **Original** and **Curated** share identical prose with six citations added to Curated, while **Sonnet 4.6** illustrates that full coverage can still overstate a count. A separate Codex agent reviewed each anonymous Analysis against the same Goal, Records and [rubric](criteria.ts). Reviewers’ judgments are advisory.

## Generate candidates

Friction's analyst [runs in Codex CLI or Claude Code](../../docs/decisions/0018-coding-agent-analysts.md). Generate several candidates with Claude Code at once:

```sh
node evals/candidates/generate.ts analysis 5
```

This drafts and checks five Analyses of the Baseline Records, each in its own two Claude Code sessions, and prints a directory with one numbered folder per candidate. Each holds `analysis.json`, or `error.txt` when a session failed or its answer failed validation. Count those failures as results. The command fails only when no candidate was saved. `trace.json` keeps the draft, so you can see what the check changed. Use `itemized` or `project-count` in place of `analysis` for a [Comparison case](../comparison/experiments.md).

Each session reads the Records in a sandbox that blocks the network and has its own temporary directory. It hides this repository and where Codex and Claude Code keep their sessions and sign-ins. The sandbox is built into macOS and needs `bubblewrap` and `socat` on Linux. The [runner](../../capabilities/analysis/integrations/claude.ts) sets the model and effort.

A different model runs a different loop. Use these candidates to find problems and compare prompts, then confirm a change with Codex, the default analyst, before relying on it.

## Review a new candidate

1. From the repository root, run `node evals/analysis/cli.ts --prompt <analysis.json> > packet.txt`. Calling Node directly keeps the task runner’s banner out of the packet.
2. Give only `packet.txt` to a fresh reviewer and save its answer as `review.json`. Record the reviewer and settings separately, and keep the rubric and reviews out of the analyst’s context.
3. Run `vp run evaluate --against curated <analysis.json> <review.json>` (or choose `original` or `sonnet`, or omit `--against curated` for a single report). Request a fresh review whenever the candidate, instructions, Goal or Records change.

Coverage checks inspect only the selected Claim’s own citations; a missing Record may still appear elsewhere. Numeric checks confirm the quoted number appears, but a reviewer can still misattribute a figure (such as mistaking eight points of CSV fixes for eight points of work underway); see [criteria.ts](criteria.ts) for extraction rules and reference calculations.

Repeat a review when a decision depends on a disputed judgment. This familiar Scenario can reveal regressions, not establish a model ranking or generalization.
