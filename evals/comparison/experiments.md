# Evaluate a Harbor Comparison

Would the Analysis help a developer decide whether the Change worked? Reviewers assess the outcome, timing, discovery, decision, accuracy and support separately. A Recommendation can be reasonable even when a reviewer would choose differently.

## Read the saved reviews

Run either command from the repository root. Both work offline and print Markdown.

```sh
node evals/comparison/cli.ts project-count
node evals/comparison/cli.ts itemized
```

Start with `project-count`. The two versions have identical numbers, Findings and citations. We [rewrote the assessment and Recommendation](cases/overclaim.json) in one to credit the new count for broader searches. In four successful Runs the agents had already chosen those searches before receiving the count. Only the fifth chose its first search afterward. It missed PLT-39. The count could still have influenced later selection.

For `itemized`, the last call in every Run saved the issues. The confirmation could help the agent report them accurately, but arrived too late to explain which issues it chose. Compare the same six saved issues and 21 points in B.R1 and C.R2. Only the earlier handoff listed PLT-48 in place of PLT-32.

Each [saved review](cases/) came from a separate Codex agent given a single anonymous packet. These judgments are advisory. Read the reasons and counterexamples before comparing verdicts. The final tables count distinct direct citations within each Claim. A correct count can lack support, and a complete set of citations can contradict a Claim.

## Evaluate a new candidate

1. Choose `itemized` or `project-count`. Print the command for that case with `node evals/comparison/cli.ts project-count --command`. Run the printed command using the [Comparison CLI](../../examples/harbor/README.md#compare-experiences-before-and-after-the-change) with live Comparison support. This spends Codex allowance and reuses the saved Runs. Without Codex, [generate candidates with Claude Code](../analysis/README.md#generate-candidates-without-codex) and use one numbered folder as the directory. Keep the rubric, labels and prior outputs out of the analyst’s context.
2. Set `dir` to the directory containing the resulting `analysis.json` and `comparison.json`. Run `node evals/comparison/cli.ts project-count --prompt "$dir" > packet.txt`. The manifest must match both archived Investigations in order, the Change and its intended effect. Keep the output files together. The manifest cannot detect a substituted Analysis.
3. Give only `packet.txt` to a fresh reviewer. The first line holds the Evaluation ID. The remaining JSON includes the [rubric](rubric.ts), [case questions](cases.ts), candidate, reference observations and Records. The packet is about 0.9 MB. Let the reviewer query it as a file. When the analyst withholds a Recommendation, a reviewer can quote the assessment explaining why or mark an omitted rationale as missed. Save the reply as `review.json` and record reviewer settings separately.
4. Run `node evals/comparison/cli.ts project-count "$dir" review.json`. The report compares the candidate with the saved Analysis. Request a fresh review when the packet changes. Repeat disputed judgments.

The evaluator checks the packet ID, quoted Claim excerpts and cited Record IDs. The reviewer determines whether the candidate’s numbers agree with the observations and whether the Evidence warrants the conclusion.

## What the Records establish

Run `vp test run evals/comparison` to check the reference observations and reviews. The [labels](cases/handoffs.json) transcribe proposed work from each PLAN in Run order, excluding alternatives and deferred issues. Each label is tied to the exact handoff by SHA-256. The checks compare it with the draft in AFTER, sum starting remaining estimates and match TURN Actions to STEP results by ID. Actions chosen together precede all their results.

Each [Investigation](../../examples/harbor/records/) has five unpaired Runs of the same synthetic Scenario with Claude Haiku 4.5. The Runs predate provider request logging, so we cannot verify identical requests. We replaced provider Action IDs, removed token usage and regenerated completion manifests. The two saved Codex Comparisons used the original Records, one pass each. Each saved Comparison stores its original assessment as a one-element array of Claims.

Use these cases to catch regressions. Use a fresh Scenario to assess generalization.
