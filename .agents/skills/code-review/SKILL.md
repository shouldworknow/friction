---
name: code-review
description: Review proposed or implemented changes for intent, correctness, design, verification and user experience. Use for self-review and independent review.
---

# Code review

Assess whether a change solves the intended problem, works correctly and leaves the codebase in good shape. Look for meaningful opportunities to improve it.

## Understand the change

Establish the intent, scope and relevant constraints. Read the surrounding code, applicable decisions and tests.

Form an independent understanding of the problem before evaluating the proposed solution.

## Arrange independent review as the implementer

When seeking independent review, give a fresh reviewer the intended outcome, constraints, a representative example and access to the whole change. Let them choose what to investigate. When preparing a pull request, include the proposed title and description so the reviewer can check them against the change.

When a fresh design perspective could materially improve the solution, ask the reviewer to start from the original objective and consider how they would solve the problem. Share relevant precedents and evidence from using the software. Encourage the agent to question assumptions and explore simpler alternatives. Compare the proposals with the existing solution against the same criteria.

If review began early, check what changed or went unreviewed before handing the work to the maintainer. Focus follow-up review on those gaps.

## Review from multiple perspectives

- **Intent.** Does the change accomplish its purpose? Is anything missing or unnecessarily included?
- **Correctness.** Does it handle relevant edge cases, failure modes and interactions with existing behavior?
- **Design.** Does it reflect the domain model, respect architectural decisions and follow our engineering principles? Could it be simpler? Can a reader follow the main steps without opening the helpers? Is each rule written in one place?
- **Verification.** Would the tests and evaluations detect meaningful regressions? Does each test check one rule, named for it, and show only what matters to it? Is it [at the right level and worth keeping](../tdd/SKILL.md#choose-where-to-test), and does it run the real code?
- **Experience.** What is it like to use? Where might someone encounter unnecessary friction?
- **Documentation.** Who needs this information, and when? Is it accurate? Is it where readers would look for it? Does it repeat information maintained elsewhere? What could be removed without making the system harder to understand or use?
- **Comments.** List every comment the change adds. Delete each one unless you can name the mistake someone would make without it, except the JSDoc Storybook displays. If it covers for an unclear name, improve the name.

Adjust the depth of review to the complexity, uncertainty and risk of the change. Use independent reviewers, specialized perspectives and adversarial investigation where they would improve the assessment.

For consequential behavior, choose a plausible failure and look for evidence that the checks would catch it. A test that failed for the right reason before a fix can provide that evidence. Where doubt remains, try reproducing the regression in a disposable copy. Distinguish a gap in the tests from a defect in the implementation.

## Review what the change leaves behind

A feature can work and pass every check while making its area harder to change. Read the files it touches in full, along with their callers, tests and documentation. Judge the area as it will be after merging, not only the lines that changed.

- **Shape.** Knowing both the old and the new behavior, would you design it this way? Look for one function that now serves two cases through optional values, booleans or repeated checks, and for steps that can't be understood alone.
- **Ownership.** Search for each new rule elsewhere in the repository, including interfaces, evaluations and tests. Would a likely change to it touch one place? Does a domain rule sit in an interface?
- **Consistency.** Compare it with the closest capability that does the same kind of work: its folders, errors, types and names. If the new way is better, say what should move to it. Two ways of doing one thing is a finding.
- **Tests.** Read the area's tests together. Which cover several rules in one case, repeat a rule tested elsewhere or run a copy of the real code? Plant a few likely mistakes in a disposable copy and report the ones no test notices.
- **Documentation.** Read each affected page as someone new to it. Which statements are now wrong, repeated or about something that isn't built? Prefer replacing text to adding it.

For each finding, sketch the better design and say what it would make easier. Name the few that matter most, and say so when the design is sound.

## Substantiate findings

Distinguish between demonstrated defects, credible risks and design concerns.

Reproduce defects where practical. Explain the conditions under which a risk would materialize. Connect design concerns to concrete consequences for callers, maintainers or users.

Prioritize findings by impact and communicate uncertainty. Avoid speculative criticism, personal preferences and issues already covered by automated checks.

## Report findings

For each substantive concern, point to the relevant change, explain its impact and give the evidence. Report any important gaps in the review.

When asked only to review, leave the implementation unchanged.

To [record an independent review](../../../docs/engineering/development.md#get-an-independent-review), the reviewer posts it as a GitHub review whose first line is `## Independent review`. It covers what was reviewed, the findings in order of importance and anything left unchecked.

## Respond to review

As the implementer, evaluate each finding on its merits regardless of reviewer consensus. Fix design, test and documentation problems that the change causes or builds on before merging, rather than listing them as follow-up. If the area needs reshaping first, do that in a separate pull request that lands before this one. Resolve routine issues within scope and [verify corrections](../verification/SKILL.md) before handoff. Explain substantive disagreements. Bring consequential decisions to the maintainer with a recommendation and the trade-offs.
