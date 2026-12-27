# A change that did nothing reads as "Can't tell"

We ran the Comparison pages once with real answers from Claude Code. Seven made
sessions served as the Baseline and six came from after a change to an error
message. The Finding we checked said that agents move a start date without
asking first, which the change didn't address.

The answer was right: 4 of 4 Sources before, 4 of 4 after, with the title "No
change seen". It had to be `unclear`, because a difference is an `improvement`,
a `regression` or `unclear`. The page therefore put it under a "Can't tell" tab
and asked what would settle it, although nothing was left to settle.

The [evaluation](../../evals/change/cases.ts) has such a case, `no-difference`,
and expects `unclear`. It checks the effect and not how the answer reads, so only
the page showed this.

A fourth effect, such as "no change", would say it. It would need its own
condition, because the same counts from one or two Sources don't show that
nothing changed.
