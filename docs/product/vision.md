# Product vision

Help developers understand and improve how humans and AI agents experience software.

Friction is for developers who take pride in their craft and are curious about how others experience their software. It should stand out through the quality of its insights.

## Problem

Software can be functionally correct while remaining unnecessarily difficult to use. Developers often struggle to see where friction occurs, understand why it happens, and determine whether their changes make things better.

## What we mean by friction

Friction is when software gets in your way.

It can be obvious or go unnoticed for years. It can be frustrating, but it can also serve a purpose. Understanding friction helps us decide what to change and what to preserve.

**The outcome tells only part of the story.** A task can be frustrating to complete and a failure can be easy to recover from. Both the outcome and the experience matter.

**Behavior is evidence.** Repeatedly switching between two pages is interesting in itself. Understanding what someone is trying to accomplish helps explain why it happens and what could be improved.

**Individual experiences matter.** A single experience can reveal something that the numbers hide.

**Friction manifests differently for humans and agents.** An ambiguous description might leave a person confused or lead an agent to choose the wrong tool. Understanding one experience can inform our investigation of the other.

## Product hypothesis

By observing how humans and AI agents use software, we can uncover meaningful opportunities for improvement that developers might otherwise miss.

## Success criterion

A developer discovers a meaningful problem they were previously unaware of, makes a change, and can demonstrate that the experience has improved.

[Evaluating Friction](../../evals/README.md) explains how we test this.

## Product principles

- **Craftsmanship.** Take pride in the details. Friction should exemplify the quality of experience it helps others achieve.
- **Simplicity.** Solve problems in the simplest effective way. Be deliberate about what we leave out.
- **Usefulness.** Respect developers’ time and attention. Help them discover what matters, understand why, and decide what to do next.

The [experience principles](experience.md) describe what using Friction should feel like.

## Current focus

We’ll start by exploring how AI agents experience MCP servers. A developer describes a goal in their own words, and an agent decides how to pursue it.

MCP gives us a good starting point. We can observe interactions directly, repeat attempts, and see how changes affect the experience.

We plan to explore web applications soon afterwards and begin investigating human experiences early.

## Longer-term direction

We want Friction to become a continuous, autonomous part of how software is built and improved.

As software evolves, Friction investigates how people and agents experience it, discovers opportunities for improvement, makes changes, and evaluates their effects.

Developers decide how much autonomy to give Friction. They can direct an investigation, review a proposed improvement, or let Friction carry it through.
