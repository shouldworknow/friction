# Build

Deliver working software through small, independently verifiable increments.

Use this playbook when introducing new capabilities or changing intended behavior. If the software doesn't do what was already intended, use [fix](fix.md).

## Understand the change

Establish the intended outcome, scope and criteria for success. For work spanning several increments, keep the current milestone and deliberate deferrals visible in the issue, plan or conversation. Revisit them when new evidence changes priorities and before recommending what to do next.

Review the closest precedents and reuse relevant evidence. [Investigate](investigate.md) gaps in your understanding of existing behavior.

Use [design](design.md) to resolve consequential decisions and [prototype](prototype.md) when an experiment would settle a trade-off. Follow established patterns where they fit.

Before implementation, establish [evaluation baselines](../skills/evaluations/SKILL.md) for any quality improvements you intend to demonstrate.

## Slice the work

Prefer vertical slices that deliver meaningful behavior across the necessary layers.

Start with the smallest increment that exercises the essential behavior or resolves the most consequential uncertainty. Sequence subsequent increments so each builds on working software.

Undertake foundational work separately when it enables a concrete need. Avoid building infrastructure for speculative requirements.

## Implement incrementally

Use [tdd](../skills/tdd/SKILL.md) to develop one behavior at a time. Apply [domain-modeling](../skills/domain-modeling/SKILL.md) and [codebase-design](../skills/codebase-design/SKILL.md) as the implementation evolves.

Simplify as you go. Use [refactor](refactor.md) for larger structural changes within scope. Revisit the design when new constraints invalidate assumptions.

When delegating independent work, keep responsibilities clear and integrate changes frequently.

## Review and verify

Use [verification](../skills/verification/SKILL.md) for each increment. Exercise the complete workflow through the affected interfaces. Compare the experience with the original intent and any evaluation baseline.

Once a substantial change works, [reconsider the design](refactor.md#reconsider-the-design) using what you learned. What did users have to verify by hand? Which decisions leaked into callers or tests? Address concrete problems within scope. Stop when further changes offer little benefit.

Use [code-review](../skills/code-review/SKILL.md) to check the whole change for gaps in behavior and regression protection. Seek independent review for substantial or consequential changes. Address substantiated findings and verify corrections.

## Complete the change

Finish when the intended behavior works and appropriate regression protection is in place. Update affected documentation and remove temporary scaffolding.

Explain what changed, how it was verified and what remains uncertain. Use [reflection](../skills/reflection/SKILL.md) to identify opportunities to improve future development.
