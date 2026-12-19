---
name: codebase-design
description: Design or improve deep modules when defining interfaces, assigning responsibilities, comparing designs or restructuring code for testability and ease of change.
---

# Codebase design

Design deep modules that provide substantial behavior through simple interfaces. Make the codebase easy to understand, change and verify.

## Design from the outside in

Start with the behavior callers need. Sketch how they would use the module before deciding how it works internally.

Walk through a call, including setup, ordering constraints and failure handling. Look for hidden assumptions and work that every caller repeats.

Use the domain language. If ownership is unclear because a concept or rule is ambiguous, revisit the [domain model](../domain-modeling/SKILL.md).

## Hide complexity

- Give each decision a clear owner. Keep related behavior and the knowledge it depends on together.
- Hide implementation choices that callers can safely ignore.
- Introduce abstractions in response to concrete needs.
- Apply the deletion test. If removing a module makes complexity disappear, question its existence. If complexity spreads across its callers, the module is earning its keep.

## Explore alternatives

Routinely consider different ways to structure a solution. For consequential decisions, develop and compare materially different designs.

Compare how callers use each design. Pick a rule likely to change and trace the impact on modules, callers and tests. Prefer designs that keep the effects local and the behavior easy to verify.

Use independent agents or prototypes when they would improve the decision.

## Design for testability

Make meaningful behavior observable through public interfaces. Keep implementation details private.

When testing requires extensive setup, excessive mocking or knowledge of internal structure, reconsider the design.

## Revisit the design

Watch for repeated workarounds, scattered knowledge and changes that routinely span unrelated modules.

Reconsider the underlying design when new requirements expose weaknesses. Look for opportunities to remove complexity as deliberately as you introduce new behavior.
