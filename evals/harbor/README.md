# Evaluate Friction on Harbor

Does the product find what matters in real sessions, and can it tell what a Change did? [Harbor](../../examples/harbor/README.md) is an example system whose saved Runs we know well. Friction imports them like a developer's own Codex sessions, and its own analysis and comparison answer.

| Case            | What the product gets                                          | What it should work out                                                    |
| --------------- | -------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `analysis`      | Five sessions of planning a cycle                              | What helped agents and the manager, and what got in the way                |
| `remaining`     | Five before and five after Harbor showed remaining estimates   | Handoffs now say how half-finished work was counted, but leave less buffer |
| `itemized`      | Five before and five after Harbor returned the saved issues    | Handoffs now list the saved issues, and it doesn't explain a missed fix    |
| `project-count` | Five before and five after Harbor counted issues in no project | Fewer drafts miss a promised fix, but the count can't take the credit      |

The analyst sees only what the sessions hold. Harbor's saved state, the facts and the expected answers are for the script and the reviewer.

## Evaluate an answer

Run from the repository root after [setup](../../docs/engineering/development.md). Only `ask` spends anything. It uses the allowance of a signed-in agent, two sessions for each answer.

```sh
node evals/harbor/cli.ts project-count ask codex 1
node evals/harbor/cli.ts project-count check answer.json
node evals/harbor/cli.ts project-count prompt answer.json > packet.txt
node evals/harbor/cli.ts project-count review answer.json review.json
```

1. **Ask.** Each answer is saved in a numbered folder. An answer that breaks the product's rules is a result too, since a developer would see a failed analysis. Its folder holds `error.txt` instead, and `tally` lists it.
2. **Check.** The script compares a Comparison with what is known: the effect on the Finding, and whether it happened in each session. It also counts the sessions that each Claim cites. A Claim about every session should reach all of them.
3. **Review.** Give only `packet.txt` to a fresh reviewer and save the reply as `review.json`. The [questions](questions.ts) cover discovery, accuracy, proportion and support. The packet says what the analyst was told, so that repeating the Finding doesn't count as discovering it. The packet is up to 0.5 MB, so let the reviewer search it as a file.
4. **Report.** The script refuses a review that misquotes the answer, cites an unknown Record or was written for another answer. It compares stated numbers with the real ones and looks up what the named Claims cite.

Give a full review to a strong model. In an earlier trial on four answers, a small one softened one serious error and missed another. Reviewers' judgments are advisory. Read the reasons, and repeat a review when a decision depends on it.

The questions, facts and expected answers are written by hand. [Tests](facts.test.ts) derive what they can from the saved Runs, and fail when a handoff or reflection that the rest were read from changes.

## What the saved answers show

```sh
node evals/harbor/cli.ts itemized
```

Without a command, a case prints [its saved answer](answers/) and the review of it. Claude Code gave one answer to each case in January 2027, and a separate agent reviewed each. `review` puts yours beside them. A review holds only for what its reviewer read, so a change to the sessions, the questions or the rest of the packet makes it out of date, and a test says which.

- **What the answers say holds.** All three Comparisons judged the Finding and every session as expected, and reviewers found no false count. Two statements mislead. The Analysis says agents opened issues one at a time, when most requested them together. The answer to `remaining` says the spare capacity stayed at one point, when remaining estimates show that it fell from four.
- **What they leave out matters.** For `itemized`, the answer calls the Change an improvement. It doesn't say that drafts with both promised fixes fell from four of five to two, or report any of the six known risks. The Analysis never says that filtering by project can hide a promised fix.
- **They don't credit a Change too easily.** The answer to `project-count` says that the count probably isn't why fewer drafts miss the fix. [Overclaim](answers/overclaim.json) is the same answer rewritten to credit the count. Claude Haiku got only the facts and told the two apart.

One answer and one review for each case can't show how often this happens. Reviewers differ too: two gave the answer to `itemized` the same verdicts on every question but one.

## Check many answers

A full review costs too much to steer by. `facts-prompt` holds the answer and [what the Records establish](questions.ts), without the Records, for `itemized` and `project-count`. Save each reply as `review.json` beside its `answer.json`, and `tally` counts the verdicts:

```sh
node evals/harbor/cli.ts project-count tally evals/harbor/output/<directory>
```

A small model is enough for this. With earlier questions like these, Claude Haiku 5.5 gave the same verdict as Claude Opus 5.6 judging each on its own in 567 of 600 cases. On whether an answer credits the count, the larger model agreed with full reviews in 30 of 30. The small one costs about $0.001 an answer instead of $1 for a full review. It finds only what we already know to look for.

## What these cases can't show

- **Familiar ground.** They informed the analyst's instructions. Use them to catch regressions, and a fresh Scenario to see whether an improvement generalizes.
- **Chance.** Five unpaired Runs on each side are few. The differences between them are known, but not what would happen in the next five.
- **Another analyst.** Findings from Claude Code don't tell how Codex, the default, would answer.
- **Missing context.** As with any other Source, an imported session doesn't hold Harbor's introduction, which gives the date, or its tool descriptions. Agents saw them and the reviewer does, but not the analyst.
