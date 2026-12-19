# Refactor

Improve the design of existing software while preserving its observable behavior.

Use this playbook when improving the structure, maintainability or testability of the codebase is the primary objective.

## Understand the problem

Find concrete examples of where the current design makes the software difficult to understand, change or verify.

Identify what should improve and which observable behavior must stay the same. Run representative checks to establish a baseline.

## Reconsider the design

Consider how you would design the affected functionality today, given what we now understand.

First ask what you can delete, combine or simplify. Use [domain-modeling](../skills/domain-modeling/SKILL.md) and [codebase-design](../skills/codebase-design/SKILL.md) to clarify ownership and deepen modules.

Use [design](design.md) for consequential decisions. Try a [prototype](prototype.md) if comparing alternatives in code would clarify the trade-offs.

## Protect existing behavior

Check for gaps in the baseline. Add tests for uncovered behavior at risk and confirm they pass before restructuring.

Use [investigate](investigate.md) to understand unexpected behavior. Keep intentional behavior changes and defect corrections separate from the refactoring.

## Refactor incrementally

Work through small, independently verifiable changes. Keep tests passing and the software working throughout.

Remove obsolete code, dependencies and transitional structures as they become unnecessary.

Reassess the direction as the design evolves. Stop when the original problem is resolved or further changes offer diminishing returns.

## Review and verify

Repeat the baseline checks. Use [verification](../skills/verification/SKILL.md) to confirm the same behavior and investigate any differences.

Use [code-review](../skills/code-review/SKILL.md) to revisit the original examples. Show what callers and tests now need to know or do, and where future changes would land. Seek independent review for substantial or consequential changes.

Explain what improved, which behavior was preserved and what trade-offs remain. Use [reflection](../skills/reflection/SKILL.md) to capture meaningful lessons.
