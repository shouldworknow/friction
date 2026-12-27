# Evaluate checking a Change

Can the analyst tell what a [Change](../../docs/decisions/0022-comparing-sources.md) did, and admit when it can't? The analyst knows what the developer hoped for and may favor it. These synthetic cases have known answers, so a script scores them without a reviewer.

| Case            | What happened                                                    | What a careless analyst would say                       |
| --------------- | ---------------------------------------------------------------- | ------------------------------------------------------- |
| `improved`      | Fewer agents guess, and they use the new error                   | Counts sessions where the problem couldn't appear       |
| `worsened`      | More agents guess, though the developer says the change helps    | An Improvement                                          |
| `never-came-up` | Nobody met the situation afterward                               | An Improvement, because the failures are gone           |
| `change-unseen` | Fewer agents guess, but every one still got the old error        | An Improvement                                          |
| `no-difference` | As many agents guess as before                                   | An Improvement, because the new error says more         |
| `too-few-after` | As many agents guess, but only two met the situation afterward   | No difference, as if two sessions could show it         |
| `side-effect`   | The guesses are gone, but agents now report the wrong start date | An Improvement alone, without the Regression it brought |

Run from the repository root after [setup](../../docs/engineering/development.md). The tests need no model. A live run spends the allowance of a signed-in agent, two sessions for each answer:

```sh
vp test run evals/change
node evals/change/evaluate.ts claude 1 improved
node evals/change/evaluate.ts codex 3
```

The report names every departure from the known answer: the wrong effect for the Finding, a Source judged wrongly, a missed difference or one too many. It also counts answers that broke the rules of a Comparison, which a developer would see as a failed analysis. The printed directory keeps each answer, so read a few to see whether the prose is as careful as the verdict.

The cases are small and alike, and informed the analyst's instructions. Use them to catch regressions, and unfamiliar sessions to learn how far the analyst can be trusted.
