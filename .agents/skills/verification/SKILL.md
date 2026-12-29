---
name: verification
description: Verify that a change works as intended. Use when selecting checks, exercising affected behavior, confirming a fix or substantiating a claim before reporting completion.
---

# Verification

Establish that a change works as intended. Support claims with evidence others can reproduce.

## Decide what to verify

Start with the intended outcome. For each claim, identify what you could observe that would confirm or contradict it. Consider what else could have regressed.

Choose checks that meaningfully exercise the affected behavior and boundaries. Scale verification to the complexity, uncertainty and risk of the change.

## Exercise the software

Verify user-facing behavior through the interfaces people and agents actually use. Inspect the resulting experience, including relevant failure modes.

Try a new flow once as a new developer would, on the real server with a temporary, empty home and [data directory](../../../docs/engineering/development.md#run-a-development-instance). Tests often run with warm caches, which hide a slow first use.

Rely on automated checks when they exercise the behavior under representative conditions.

For a bug fix, repeat the original check and compare the results before and after the change. If reproduction remains impractical, use the [diagnosis](../debugging/SKILL.md) to test the suspected mechanism. State which parts of the original failure remain unverified.

Measure improvements against a comparable baseline. Use [evaluations](../evaluations/SKILL.md) to assess changes in quality.

## Build confidence

Run the smallest set of checks that provides sufficient confidence. Broaden verification when failures, unexpected results or unresolved risks warrant it.

Reuse results while the relevant code, dependencies, configuration and runtime conditions remain unchanged.

Leave to CI what it will repeat on the pull request. Run [the checks your change could affect](../../../docs/engineering/development.md#check-a-change), open or update the pull request, then fix what CI finds. Do the same after merging `main`. Until CI passes, report its result as pending.

When verification is difficult, look for opportunities to improve the tooling, observability or development environment.

## Communicate evidence

Explain what was verified, how it was verified and what the results established.

Preserve enough evidence to repeat the checks. Redact sensitive details before saving or sharing it. Make limitations, failures and remaining uncertainty explicit.
