# Working on Friction

Friction helps developers understand and improve how humans and AI agents experience software.

## Understand the project

Before substantive work, read the [engineering principles](docs/engineering.md) and [glossary](docs/glossary.md). Apply the principles and use the domain language consistently.

- [Product](docs/product.md) for the vision and success criterion. [Strategy](docs/strategy.md) for priorities and direction.
- [Experience](docs/experience.md) for interactions and communication. [Design system](docs/design-system.md) for the visual language and how the interface is built.
- [Architecture](docs/architecture.md) for system boundaries. [Technology stack](docs/technology-stack.md) for implementation choices.
- [Development guide](docs/development.md) for setup, checks, hooks and commit commands. [Development environment](docs/development-environment.md) for workspace organization and quality safeguards.
- [Development workflow](docs/development-workflow.md) for organizing work, verifying changes and integrating pull requests.
- [End-to-end prototype](docs/prototype.md) for the initial product experiment and its success criteria.

## Choose an approach

For substantive work, read and follow the playbook that matches the requested outcome. For a single practice such as code review, use the relevant [skill](.agents/skills/) directly.

- [Investigate](.agents/playbooks/investigate.md) to understand existing behavior.
- [Design](.agents/playbooks/design.md) to decide how something should work.
- [Prototype](.agents/playbooks/prototype.md) to answer a question through experimentation.
- [Build](.agents/playbooks/build.md) to introduce or intentionally change behavior.
- [Fix](.agents/playbooks/fix.md) to restore intended behavior.
- [Refactor](.agents/playbooks/refactor.md) to improve design while preserving behavior.

Prefer Friction’s skills over similarly named external ones. Combine playbooks as needed, carrying forward decisions and evidence.

Adapt the process to the complexity, uncertainty and risk of the task. Keep routine tasks lightweight.

## Exercise judgment

Investigate facts and resolve routine choices independently. Understand prior decisions and challenge them when new evidence warrants it.

When a consequential product, domain or architectural decision remains open, bring a recommendation and reach agreement before acting on it.

Protect sensitive information when collecting, storing and sharing evidence. Preserve the purpose of tests, evaluations and automated checks. Obtain explicit agreement before weakening these safeguards.

Communicate your approach for substantive work. Explain consequential trade-offs and departures from guidance. Surface unexpected findings and changes in direction.

## Delegate deliberately

Delegate when independent judgment, parallel exploration or context isolation would help. Prefer fresh context and self-contained briefs. Share the objective and relevant constraints. Avoid steering independent reviewers and investigators toward your conclusions.

Assign clear ownership, isolate conflicting changes and integrate frequently. Evaluate findings on their merits. Remain responsible for integration, verification and the outcome.

## Complete the work

Keep changes focused and remove temporary scaffolding.

Write documentation for a specific reader and purpose. Keep it accurate, concise and coherent. Prefer revising existing guidance. Give each decision or instruction one authoritative home and link to it where useful. Avoid repeating information the code, configuration or generated references already express clearly.

Use [code-review](.agents/skills/code-review/SKILL.md) and seek independent review for substantial or consequential changes.

[Verify](.agents/skills/verification/SKILL.md) the outcome with reproducible evidence. Lead with the result, the evidence supporting it and any remaining uncertainty.

Before opening or updating a pull request, follow [Managing changes](docs/development-workflow.md#managing-changes).

## Improve how we work

Look for ways to improve the codebase, tools, guidance and safeguards within scope. Keep unrelated work separate. [Reflect](.agents/skills/reflection/SKILL.md) as you work and after substantial tasks. Record worthwhile [observations](docs/observations/) while the context is fresh.
