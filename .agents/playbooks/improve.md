# Improve

Improve the design of code that recent features made harder to change, in small pull requests that [merge without a person](../../docs/decisions/0020-improvements-merge-after-review.md).

Use this playbook when asked to look for improvements yourself. To carry out a particular refactoring, use [refactor](refactor.md).

## Check that you may start

Stop and say why if `main` is broken, an improvement is still open, one was reverted since the last run, or five were opened today.

## Choose one area

Read what merged in the last week and the files that changed most. Look for a decision made in several places, a concept with two names or shapes, or a module whose callers must know how it works inside.

Skip files that an open pull request changes, and areas a feature branch changed in the last day.

Before changing anything, write down:

- **Problem:** what is wrong and where, and which change made it worse.
- **Cost:** a likely feature that this makes harder.
- **Steps:** the small pull requests that would fix it.

Stop if you can't name a real cost. Changing nothing is a good result. Fix missing tests, outdated documentation and dead code only where that supports the improvement.

## Leave some things to a person

If the improvement needs one of these, report it instead:

- a change to [protected files](../../tools/checks/protected-files.ts)
- a change to what the CLI prints or accepts, what the MCP tools promise, or a saved data format
- a new production dependency or suppression
- a different expectation in an existing test
- a bug fix

## Test first

Run [mutation testing](../../docs/engineering/development.md#check-a-change) on the files you will change:

```sh
vp exec fallow mutation <files> --runner-project unit --allow-side-effects --time-budget 8m
```

If it misses a mistake in behavior you will move, add only tests in the first pull request. Break the code by hand to see each one fail. Refactor after they merge, without editing them.

## Submit one step at a time

Make one small change, then have a fresh agent try to reject it by running the old and new versions. Close the change if the code is only different, not better.

Open the pull request with the problem and its cost in the description, and give it the `improvement` label straight away. When CI passes, [a workflow](../../.github/workflows/improvements.yml) reviews it, then approves and merges it or says why not. Never approve, merge or queue an improvement yourself, whatever your credentials allow.

If the review finds a real defect, fix it once. If it rejects the change again, or says a person must decide, leave the pull request open and stop.

Start the next step when the last one has merged and `main` is green. Finish when the area has nothing left worth fixing, or at five pull requests a day.

## Report

In five lines or fewer, say what the problem was, what merged, what was rejected and what needs a person.
