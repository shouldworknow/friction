# 22. Check a Change against later Sources

**Status:** Accepted, 2026-12-27

## Context

A Finding says what might help, but Friction can't yet show whether a Change did. The [prototype](../product/prototype.md#comparison) repeats one Scenario, so its Runs are alike before and after. Imported sessions pursue different Goals, and a problem that is missing later may never have had the chance to appear. We could refuse to judge them, show only counts, or name an Improvement or a Regression under conditions.

## Decision

Start a Comparison from a Finding. The developer describes the Change and chooses later Sources. The Baseline is every Source the Finding's Investigation examined, because the ones that show the Finding would make almost any Change look like an Improvement.

Name an Improvement or a Regression only when the situation came up both before and after, and the Records show Actors using what changed. Say that a Change made no difference to the Finding only when the Records show it in use, the situation came up in at least three Sources on each side, and it still happens in the same share of them, or as near to it as the number of Sources on the smaller side allows. Otherwise, say that Friction can't tell. Count only the Sources where the situation came up.

Answer for the Finding first, then report other differences that matter to the Actor or the developer. Treat the Comparison as an Investigation with a Baseline: list it with the others and link it from its Finding.

## Consequences

- A few sessions with different Goals can suggest that a Change helped, but not prove it. Friction explains in its interpretation how likely the Change is to be the cause. Repeated Runs of one Scenario remain the stronger test.
- Three Sources on each side are few. They keep one or two that agree by chance from passing for no difference, but a small difference can still go unseen.
- The analyst decides where a situation came up, and a wrong call changes the counts. A developer needs to see that call for each Source.
- The analyst knows what the Change was meant to do and may favor it. [Evaluate this](../../evals/change/README.md) before relying on what it names.
- Friction refuses an answer that [breaks these conditions](../../capabilities/analysis/core/comparison.ts), so the analyst can't name an Improvement where its own counts show no difference. It doesn't check which way an effect went, because a Finding can describe something that helps. The analyst decides that, and whether a Record shows the Change in use.
- [Removing a Source](0021-saved-investigations.md) takes it out of later Comparisons, which say how much of the Baseline is gone. Records added to a Source since the Investigation don't join the Baseline, because they may come from after the Change.
- Both sides together must fit in one Analysis. A Finding from a very large Investigation can leave too little room for later Sources.
- Investigations now mix questions and Changes in one list. Revisit this when Comparisons are hard to find there.
