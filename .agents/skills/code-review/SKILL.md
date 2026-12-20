---
name: code-review
description: Review proposed or implemented changes for intent, correctness, design, verification and user experience. Use for self-review and independent review.
---

# Code review

Assess whether a change solves the intended problem, works correctly and leaves the codebase in good shape. Look for meaningful opportunities to improve it.

## Understand the change

Establish the intent, scope and relevant constraints. Read the surrounding code, applicable decisions and tests.

Form an independent understanding of the problem before evaluating the proposed solution.

## Review from multiple perspectives

- **Intent.** Does the change accomplish its purpose? Is anything missing or unnecessarily included?
- **Correctness.** Does it handle relevant edge cases, failure modes and interactions with existing behavior?
- **Design.** Does it reflect the domain model, respect architectural decisions and follow our engineering principles? Could it be simpler?
- **Verification.** Would the tests and evaluations detect meaningful regressions?
- **Experience.** What is it like to use? Where might someone encounter unnecessary friction?
- **Documentation.** Who needs this information, and when? Is it accurate? Is it where readers would look for it? Does it repeat information maintained elsewhere? What could be removed without making the system harder to understand or use?

Adjust the depth of review to the complexity, uncertainty and risk of the change. Use independent reviewers, specialized perspectives and adversarial investigation where they would improve the assessment.

## Substantiate findings

Distinguish between demonstrated defects, credible risks and design concerns.

Reproduce defects where practical. Explain the conditions under which a risk would materialize. Connect design concerns to concrete consequences for callers, maintainers or users.

Prioritize findings by impact and communicate uncertainty. Avoid speculative criticism, personal preferences and issues already covered by automated checks.

## Report findings

For each substantive concern, point to the relevant change, explain its impact and give the evidence. Report any important gaps in the review.

When asked only to review, leave the implementation unchanged.

## Respond to review

As the implementer, evaluate each finding on its merits regardless of reviewer consensus. Explain disagreements and [verify corrections](../verification/SKILL.md) within the agreed scope.
