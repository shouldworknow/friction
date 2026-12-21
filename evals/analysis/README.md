# Evaluate a Harbor Analysis

This Evaluation covers the five [Baseline Runs](../../examples/harbor/README.md#what-the-records-cover). Use the [Comparison cases](../comparison/README.md) to review Findings across Investigations.

Run `vp run evaluate` to compare three [saved reviews](cases/) offline. A separate Codex agent reviewed each anonymous Analysis against the same Goal, Records and [rubric](criteria.ts). The names identify the Analyses. The reviewers’ judgments are advisory.

**Original** and **Curated** use identical prose and cite the same 81 distinct Records. Curated adds six citations where a reader needs them. In the first Finding’s first Claim (`F1.C1`), the fifth reflection lets a reader check that exactly four actors reported doing the arithmetic themselves. Run 4 mentions verification without saying how. In `F2.C1`, five assignment calls tie the shared response `D35` to each Run that saved both promised CSV fixes.

**Sonnet 4.6** cites every reflection but overstates how many explicitly report manual arithmetic. Coverage measures which Records a Claim cites. Read the excerpts and reasons to decide what those Records establish.

## Review a new candidate

1. From the repository root, substitute the path to the generated `analysis.json` in `node evals/analysis/cli.ts --prompt analysis.json > packet.txt`. Calling Node directly keeps the task runner’s banner and filename out of the packet.
2. Give only `packet.txt` to a fresh reviewer and ask it to save its answer as `review.json`. Record the reviewer and settings separately. Keep the rubric and reviews out of the analyst’s context.
3. Run `vp run evaluate --against curated analysis.json review.json`. You can also choose `original` or `sonnet`, or omit `--against curated` for a single report. Request a fresh review if the candidate, instructions, Goal or Records change.

Friction compares citations wherever the same Claim statement appears exactly once in each Analysis, even if it moved. It skips repeated or changed wording. For a fresh Analysis with no exact matches, start with what the reviewers found important and compare the excerpts directly.

The two coverage checks follow the Claims reviewers selected about manual arithmetic and saved fixes. Friction checks the reported gaps against those Claims’ own citations. A Record missing from a Claim may appear elsewhere, including in the reviewer’s Evidence.

The numeric comparisons use reviewer-selected excerpts. Friction checks that the quoted number appears, but a reviewer could mistake eight points of CSV fixes for eight points of work underway. Only explicit counts are compared. “All five” counts. “Every Run” implies a number. “Not extracted” means the reviewer supplied no number. The reference includes repeated calls in the total, uses distinct issues for exhaustive retrieval, sums estimates for in-progress issues in the draft and uses reviewed reflections for manual arithmetic.

Repeat a review when a decision depends on a disputed judgment. This familiar Scenario can reveal regressions in these cases. It cannot establish a model ranking or how well a change generalizes.
