# Engineering principles

These principles guide how developers and coding agents build Friction together.

## Model the domain

Practice domain-driven design. Develop a shared language and use it consistently in conversation, documentation, tests, and code.

Challenge assumptions, explore concrete scenarios, and refine the model as our understanding deepens. Make important distinctions and rules explicit in the code.

## Focus on what matters most

Identify the few things likely to contribute most to the intended outcome. Prioritize them and revisit your assumptions as you learn.

Weigh the expected benefit of further work against its cost in time, complexity and maintenance. Stop when the intended outcome is achieved and further effort is unlikely to make a meaningful difference.

## Design for change

Build for what we understand today. Keep decisions easy to revisit as we learn.

Let abstractions emerge from real needs, and remove them when they no longer serve a purpose.

## Build deep modules

Keep related behavior together and hide complexity behind simple interfaces. A good module provides substantial functionality while asking little of its callers.

Keep knowledge of a decision close to the code that implements it. When that decision changes, the effects should remain local.

## Write for the reader

Make the intent and structure of code easy to understand. Use names that express the domain. Group related statements together and separate distinct steps visually. Prefer improving the code over adding comments.

## Practice test-driven development

Use TDD by default, working one behavior at a time. Make exceptions for exploratory work.

Test observable behavior through public interfaces. Write tests that protect against regressions, withstand refactoring, provide fast feedback, and are easy to maintain.

## Evaluate continuously

Treat evaluations as a first-class development practice alongside automated testing. Use them to understand how changes affect the quality of Friction’s insights.

Learn from real experiences and failures. Compare approaches and use human judgment to refine how we evaluate quality.

## Prove it works

Verify changes against the actual software. Reproduce problems before fixing them and measure improvements against a baseline.

Substantiate claims with evidence others can reproduce. Be honest about what remains uncertain.

## Make the right thing easy

Design the codebase and [development environment](development-environment.md) so that good practices come naturally.

When mistakes recur, address them through architecture, types, tooling, or automated checks. Reserve written guidance for decisions that require judgment.

## Leave things better than you found them

Look for opportunities to improve the codebase, the tools, and the experience of working with them. Keep changes focused. When an improvement deserves separate attention, record the friction while the context is fresh.
