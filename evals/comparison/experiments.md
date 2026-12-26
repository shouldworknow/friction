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

1. Choose `itemized` or `project-count`. Print the command for that case with `node evals/comparison/cli.ts project-count --command`. Run the printed command using the [Comparison CLI](../../examples/harbor/README.md#compare-experiences-before-and-after-the-change) with live Comparison support. This spends Codex allowance and reuses the saved Runs. Without Codex, [generate candidates with Claude Code](../analysis/README.md#generate-candidates) and use one numbered folder as the directory. Keep the rubric, labels and prior outputs out of the analyst’s context.
2. Set `dir` to the directory containing the resulting `analysis.json` and `comparison.json`. Run `node evals/comparison/cli.ts project-count --prompt "$dir" > packet.txt`. The manifest must match both archived Investigations in order, the Change and its intended effect. Keep the output files together. The manifest cannot detect a substituted Analysis.
3. Give only `packet.txt` to a fresh reviewer. The first line holds the Evaluation ID. The remaining JSON includes the [rubric](rubric.ts), [case questions](cases.ts), candidate, reference observations and Records. The packet is about 0.9 MB. Let the reviewer query it as a file. When the analyst withholds a Recommendation, a reviewer can quote the assessment explaining why or mark an omitted rationale as missed. Save the reply as `review.json` and record reviewer settings separately.
4. Run `node evals/comparison/cli.ts project-count "$dir" review.json`. The report compares the candidate with the saved Analysis. Request a fresh review when the packet changes. Repeat disputed judgments.

The evaluator checks the packet ID, quoted Claim excerpts and cited Record IDs. The reviewer determines whether the candidate’s numbers agree with the observations and whether the Evidence warrants the conclusion.

## Check many candidates

A blind review reads the whole packet, so it costs too much to steer by. Two cheaper measures catch the problems these cases are known for. Use them to compare prompts across many candidates, then confirm a change with blind reviews.

- **Citations.** `node evals/comparison/cli.ts project-count --citations "$dir"` prints the citation table without a review. The Runs column counts the Runs from which a Claim cites any Record. A Claim about every Run should show `5/5 + 5/5`.
- **Checks.** `node evals/comparison/cli.ts project-count --checks "$dir"` prints a short prompt that holds the candidate's Claims and [what the Records establish](checks.ts) for the case, without the Records. Give it to a fresh reviewer and save the reply as `checks.json` beside `analysis.json`. Then `node evals/comparison/cli.ts project-count --verdicts "$candidates"` counts the verdicts across a directory of numbered candidates. It names the candidates that have no reply and the replies it rejected, such as one whose quote isn't in any Claim.

`itemized` checks whether the candidate found six known risks. `project-count` checks for four known errors: crediting the count for searches chosen before it arrived, saying B.R3 kept all in-progress work, calling the handoffs' arithmetic correct throughout and saying that no handoff presents PLT-39 as promised.

A small model is enough for the checks. On 140 candidates, Claude Haiku 5.5 with this prompt gave the same verdict as Claude Opus 5.6 judging each check on its own in 567 of 600 cases, for about $0.001 a candidate. A blind review cost about $1. Most disagreements were between `precise` and `silent`. Judged by Opus, the timing check agreed with blind reviews on 30 of 30 candidates, and the in-progress and arithmetic checks on 25 of 25.

The checks find only what we already know to look for, so they can't replace a blind review. Give that to a strong model. On four candidates, Haiku as the blind reviewer softened one serious error and missed another.

## What the Records establish

Run `vp test run evals/comparison` to check the reference observations and reviews. The [labels](cases/handoffs.json) transcribe proposed work from each PLAN in Run order, excluding alternatives and deferred issues. Each label is tied to the exact handoff by SHA-256. The checks compare it with the draft in AFTER, sum starting remaining estimates and match TURN Actions to STEP results by ID. Actions chosen together precede all their results.

Each [Investigation](../../examples/harbor/records/) has five unpaired Runs of the same synthetic Scenario with Claude Haiku 4.5. The Runs predate provider request logging, so we cannot verify identical requests. We replaced provider Action IDs, removed token usage and regenerated completion manifests. The two saved Codex Comparisons used the original Records, one pass each. Each saved Comparison stores its original assessment as a one-element array of Claims.

Use these cases to catch regressions. Use a fresh Scenario to assess generalization.
