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

Let each cycle inform the next. Avoid writing an entire suite of tests against an imagined implementation. When several layers must exist before anything runs, get one thin path working with a single test first.

Reassess the overall design during review.

## Test behavior

Exercise public interfaces and use the domain language to describe expectations.

Derive expected results from a rule or worked example. Avoid repeating the implementation’s calculation in the assertion.

Favor tests that protect against regressions, withstand refactoring, provide fast feedback and are easy to maintain.

## Choose where to test

Test each rule once, at the lowest level that a real caller uses. Test it again higher up only if that level could break it separately.

| Rule                                           | Test it through                                                                                                                                                        | Leave out                                                                          |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Pure logic, such as masking, search and paging | The module’s main function, without a database. A helper with substantial logic can have its own tests, called as its real callers call it.                            | Private functions and simple helpers                                               |
| Saving, locking and permissions                | The operation the application calls, with real PostgreSQL. One normal path, plus what pure tests can’t reach.                                                          | Copies of the operation written for tests                                          |
| MCP and HTTP                                   | One normal path, plus access and invalid requests                                                                                                                      | Rules tested below                                                                 |
| CLI                                            | What the developer sees and answers, plus one complete journey                                                                                                         | Rules tested below                                                                 |
| Interface                                      | A component in a real browser, plus a few complete journeys. See [which visual checks to write](../../../foundations/design-system/README.md#test-looks-and-behavior). | Markup, class names and component state                                            |
| Lint rules and repository checks               | The real tool, run on example files                                                                                                                                    | Hand-made syntax trees, except for many variants of a rule the real tool also runs |
| Evaluations                                    | The real evaluation code, with only the model or agent replaced                                                                                                        | Facts about saved data                                                             |

Test helpers can prepare data and look up what was saved. They must not reimplement or bypass the behavior under test.

## Manage dependencies

Prefer real implementations, including collaborating domain objects and infrastructure we control.

Substitute dependencies when doing so improves determinism, speed or safety. Keep substitutes faithful to the behavior of their real counterparts.

Verify interactions when the interaction itself is part of the observable behavior, such as a request to an outside service. Don’t assert calls that only fetch data. Check the result instead.

When extensive mocking or complicated setup is necessary, reconsider the [module design](../codebase-design/SKILL.md).

## Protect test quality

Investigate coverage gaps for missing behavior and overlooked risks. Avoid tests that increase coverage without providing meaningful protection.

When a test passes the first time it runs, or a change moves the safeguard it covers, break the rule it protects once, in a disposable copy, and confirm that it fails. A test can pass for another reason:

- `@ts-expect-error` accepts any type error on the line. Remove the type that the test protects and see the check fail.
- Random IDs can happen to fall in the expected order. When a test checks an order, make every other likely order give a different result.

When a test fails unexpectedly, establish whether the behavior or the expectation is wrong before changing either.

A refactoring that has to change tests is a warning sign. The tests may depend on how the code is written, or the behavior may have changed. Find out which before editing them.

## Decide whether a test is worth keeping

A test is worth keeping if a plausible mistake would make it fail and no other test would catch that mistake as well. Its upkeep and the attention it takes count against it, however quickly it was written.

Before deleting a test, name the rule it protects and the test that still covers it. In a disposable copy, break that rule and confirm the remaining test fails. If nothing else fails, keep the test or move the rule to a better level. Deleting a test whose rule would go unprotected weakens a safeguard and needs explicit agreement.

A test that no change to our code could fail protects nothing, such as one that checks facts about saved data. Delete it and say so in the pull request.

## Handle exceptions deliberately

Exploratory work may proceed without TDD. Before keeping prototype code for production, test its intended behavior and confirm the tests catch plausible failures. Resume TDD for further changes.

If a useful automated test remains impractical after reconsidering the boundary, design and tooling, explain why and [verify the behavior](../verification/SKILL.md) through the strongest practical alternative.
