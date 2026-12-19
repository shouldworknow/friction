---
name: tdd
description: Use test-driven development by default when adding or changing production behavior or fixing bugs. Work one behavior at a time through failing tests, implementation and refactoring.
---

# Test-driven development

Develop behavior incrementally through failing tests. Use tests to guide design, protect against regressions and document how the software behaves.

## Work one behavior at a time

- **Red.** Write a test for the next behavior. Run it and confirm it fails for the intended reason.
- **Green.** Write the simplest implementation that satisfies the behavior. Confirm the test passes.
- **Refactor.** Improve the design while keeping tests green.

Let each cycle inform the next. Avoid writing an entire suite of tests against an imagined implementation.

Reassess the overall design during review.

## Test behavior

Choose the narrowest boundary that meaningfully verifies the behavior. Exercise public interfaces and use the domain language to describe expectations.

Derive expected results from a rule or worked example. Avoid repeating the implementation’s calculation in the assertion.

Favor tests that protect against regressions, withstand refactoring, provide fast feedback and are easy to maintain.

## Manage dependencies

Prefer real implementations, including collaborating domain objects and infrastructure we control.

Substitute dependencies when doing so improves determinism, speed or safety. Keep substitutes faithful to the behavior of their real counterparts.

Verify interactions when the interaction itself is part of the observable behavior.

When extensive mocking or complicated setup is necessary, reconsider the [module design](../codebase-design/SKILL.md).

## Protect test quality

Investigate coverage gaps for missing behavior and overlooked risks. Avoid tests that increase coverage without providing meaningful protection.

When a test fails unexpectedly, establish whether the behavior or the expectation is wrong before changing either.

## Handle exceptions deliberately

Exploratory work may proceed without TDD. Before keeping prototype code for production, test its intended behavior and confirm the tests catch plausible failures. Resume TDD for further changes.

If a useful automated test remains impractical after reconsidering the boundary, design and tooling, explain why and [verify the behavior](../verification/SKILL.md) through the strongest practical alternative.
