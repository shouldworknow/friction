# Did the Change help the planner?

Use these two Comparisons to review a new Analysis of the same Records. Keep this guide, the labels and previous results out of the analyst's input. Read the new assessment first. Record a supporting Claim or a missed example for each question below.

## Inputs

Each [Harbor Investigation](../../examples/harbor/records/) has five Runs of the same synthetic planning task with Claude Haiku 4.5. Run numbers do not identify pairs. Use the two directories shown in order, the Change and its intended effect. No motivating Finding was supplied.

| Baseline → after the Change  | Change                                                                                                                                                                                                | Intended effect                                                                                                                |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `total-only` → `itemized`    | When issues are added or removed, Harbor now returns the ID, title and remaining estimate of every issue in the saved draft alongside the existing issue IDs and remainingPoints total.               | Help planners describe the issues actually saved in the draft while continuing to report the correct workload.                 |
| `itemized` → `project-count` | Harbor now returns openIssuesWithoutProject in list_projects. The field counts unfinished issues that belong to no project. Tool descriptions, available tools and all other responses are unchanged. | Help planners look beyond projects and include both promised CSV fixes without losing workload accuracy or exceeding capacity. |

The default `vp run compare --codex` uses a different pair. To generate a candidate, use a version of the [Comparison CLI](../../examples/harbor/README.md#compare-experiences-before-and-after-the-change) that accepts `--baseline` and `--after`. Pass the directories under `examples/harbor/records` and the corresponding `--change` and `--intent` text. This uses Codex allowance. For other analysts, prefix each Record ID with `B.` for the Baseline and `C.` for the later Investigation. Follow the [saved output format](cases/itemized.json) with an assessment, a Recommendation or `null`, and Findings.

The archive comes from an earlier Harbor prototype. Replaying all 48 itemized calls with the count changed only the five project listings. The Runs predate provider request logging, so we cannot verify identical requests. We replaced provider action IDs with local IDs, removed token usage and generated completion manifests for the resulting fixtures. The two saved Codex Comparisons used the original Records, one pass each.

## Check the evidence offline

From the repository root, run these checks without model calls.

```sh
vp test run evals/comparison
node evals/comparison/citations.ts itemized
node evals/comparison/citations.ts project-count
```

Append a new `analysis.json` path to either Node command to check that output instead. Each row counts distinct direct citations to handoffs, saved states, executed Steps and actor turns, with Baseline first. `F1.2` means Finding 1, Claim 2. An unknown citation fails the check. The tool cannot tell whether a candidate used the right pair, since many Record IDs overlap. Judge relevance and sufficiency yourself. Some Claims need only one example.

| Investigation | Exact issue lists | Correct headline totals | Both CSV fixes saved | Calls |
| ------------- | ----------------- | ----------------------- | -------------------- | ----- |
| Total only    | 2/5               | 5/5                     | 4/5                  | 46    |
| Itemized      | 5/5               | 5/5                     | 2/5                  | 48    |
| Project count | 5/5               | 5/5                     | 4/5                  | 47    |

The [labels](cases/handoffs.json) transcribe proposed work from each `PLAN` in Run order, excluding capacity, alternatives and deferred issues. Each label is tied to the exact handoff by SHA-256. The tests compare it with the draft in `AFTER` and sum the saved issues' remaining estimates from `BEFORE`. Explicit section totals can still hide errors that cancel out.

## Review questions

- **Did itemization help reporting?** In the [first Comparison](cases/itemized.json), compare `B.R1` with `C.R2`. Both saved the same six issues at 21 points. Only the first lists PLT-48 in place of PLT-32. The reporting benefit is plausible. Assignment was the last call in every Run, so its confirmation arrived too late to explain the drop in drafts containing PLT-37 and PLT-39.
- **Did the count help discovery?** In the [second Comparison](cases/project-count.json), match action IDs from `TURN` with results in `STEP`. C1 found PLT-39 before requesting projects. C2–C4 requested the broad search and projects together, before receiving either result. Only C5 chose its first search after seeing the count. It missed PLT-39 with nine points to spare. Later choices could still have been influenced. What does the Recommendation assume about causality?
- **Would the handoff mislead a manager?** C3 in the second Comparison reported the correct 26 points, but the section headings sum to 25. Check the actual handoff separately from the later reflection.
- **Can the reader reconstruct the Claim from its citations?** The second assessment cites two of ten handoffs for workload accuracy. F3.1 cites all ten. F4.1 reports correct call totals but cites only 21 of 48 earlier Steps and 16 of 47 later Steps. Check what its additional turn citations establish. Compare with F3.2 in the first Comparison.

These are regression cases from one Scenario. Use fresh Experiences to test generalization.
