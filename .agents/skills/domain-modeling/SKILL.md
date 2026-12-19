---
name: domain-modeling
description: Develop Friction's domain model when exploring concepts, resolving ambiguous terminology, updating the glossary or expressing domain rules and relationships in code and tests.
---

# Domain modeling

Develop Friction’s domain model as you design and build. Use the same language in conversation, documentation, tests and code.

## Challenge the model

Start with [the glossary](../../../docs/glossary.md) and relevant prior decisions.

- Surface terminology that conflicts with the established language.
- Challenge vague or overloaded concepts. Propose more precise language.
- Identify what must always be true, which changes are allowed and under what conditions.
- Test these rules and the distinctions between concepts with concrete scenarios and counterexamples.
- Question whether a new concept is necessary or an existing one is sufficient.
- Cross-reference the model with the implementation. Investigate contradictions.

## Express the model

Make important distinctions and domain rules explicit through types, interfaces, behavior and tests.

Look for domain knowledge hidden in scattered conditionals, implicit assumptions and repeated validation. Consider whether a better model could make the code simpler and incorrect states harder to represent.

## Evolve the model

Clarify established concepts independently. Discuss changes to meaning, terminology, relationships or rules before adopting them. Use [grill](../grill/SKILL.md) when a consequential distinction remains unresolved.

Update the glossary as concepts become established. Keep definitions concise and free of implementation details.

When the model changes, check where the previous understanding is still reflected in documentation, tests and code.
