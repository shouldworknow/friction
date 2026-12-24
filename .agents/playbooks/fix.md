# Fix

Correct unintended behavior, address its underlying cause and protect against regression.

Use this playbook when resolving defects, regressions or unexpected behavior. If the intended behavior itself is new or changing, use [build](build.md).

## Establish the intended behavior

Understand the reported problem, who it affects and what should happen instead.

Review relevant documentation, tests and prior decisions. Use [grill](../skills/grill/SKILL.md) when the intended behavior is unclear or the proposed correction would change an established expectation.

## Diagnose the problem

Use [debugging](../skills/debugging/SKILL.md) to reproduce the failure and establish its cause. If reproduction remains impractical, [investigate](investigate.md) traces or recorded state. If the evidence cannot establish a cause, explain what is missing and defer the fix.

Look for other manifestations of the same cause.

## Correct the behavior

Use [tdd](../skills/tdd/SKILL.md) to protect against recurrence. Confirm the regression test fails for the intended reason without the fix and passes with it. When automation is impractical, explain why and use the strongest practical alternative.

Address the cause where the relevant responsibility belongs. Correct related manifestations when they are understood and reasonably within scope.

Use [design](design.md) for consequential changes to the model or architecture. [Refactor](refactor.md) where necessary to correct the cause. Keep unrelated improvements separate.

If a correction fails, revisit the diagnosis and test its assumptions before trying another.

## Review and verify

Use [verification](../skills/verification/SKILL.md) to check the original failure and nearby behavior. If the original conditions cannot be recreated, test the failure mechanism and state what remains unverified.

Use [code-review](../skills/code-review/SKILL.md) to assess scope and unintended consequences. Seek independent review for substantial or consequential changes.

## Complete the change

Explain the cause, how the correction addresses it and what protects against recurrence.

Use [reflection](../skills/reflection/SKILL.md) to identify opportunities to prevent similar defects or make future investigations easier.
