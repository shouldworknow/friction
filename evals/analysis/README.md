# Evaluate a Harbor Analysis

This Evaluation covers the five [Baseline Runs](../../examples/harbor/README.md#what-the-records-cover). Use the [Comparison cases](../comparison/README.md) to review Findings across Investigations.

Run `vp run evaluate` to compare three [saved reviews](cases/) offline: **Original** and **Curated** share identical prose with six citations added to Curated, while **Sonnet 4.6** illustrates that full coverage can still overstate a count. A separate Codex agent reviewed each anonymous Analysis against the same Goal, Records and [rubric](criteria.ts). Reviewers’ judgments are advisory.

## Review a new candidate

1. From the repository root, run `node evals/analysis/cli.ts --prompt <analysis.json> > packet.txt`. Calling Node directly keeps the task runner’s banner out of the packet.
2. Give only `packet.txt` to a fresh reviewer and save its answer as `review.json`. Record the reviewer and settings separately, and keep the rubric and reviews out of the analyst’s context.
3. Run `vp run evaluate --against curated <analysis.json> <review.json>` (or choose `original` or `sonnet`, or omit `--against curated` for a single report). Request a fresh review whenever the candidate, instructions, Goal or Records change.

Coverage checks inspect only the selected Claim’s own citations; a missing Record may still appear elsewhere. Numeric checks confirm the quoted number appears, but a reviewer can still misattribute a figure (such as mistaking eight points of CSV fixes for eight points of work underway); see [criteria.ts](criteria.ts) for extraction rules and reference calculations.

Repeat a review when a decision depends on a disputed judgment. This familiar Scenario can reveal regressions, not establish a model ranking or generalization.
