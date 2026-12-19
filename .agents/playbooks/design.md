# Design

Develop a coherent solution to a well-understood problem. Resolve consequential decisions and preserve the reasoning behind them.

Use this playbook when designing a capability, evolving the domain model or making significant architectural or implementation decisions.

## Understand the problem

Establish the intended outcome, constraints and criteria for success. Explore concrete scenarios, including failure modes. Check whether existing capabilities already meet the need or a smaller change would suffice.

Review relevant principles and prior decisions. Revisit a decision when new evidence challenges its assumptions.

Build on existing evidence. Use [investigate](investigate.md) for unresolved factual questions and [grill](../skills/grill/SKILL.md) to clarify consequential trade-offs.

## Explore solutions

Use [domain-modeling](../skills/domain-modeling/SKILL.md) to clarify concepts, relationships and rules. Use [codebase-design](../skills/codebase-design/SKILL.md) to establish responsibilities, interfaces and ownership.

Use [research](../skills/research/SKILL.md) when existing approaches in other projects could inform the design.

Compare materially different approaches from the perspectives of users and maintainers. Consider how to test the behavior, evaluate its quality and observe failures in use.

Use [prototype](prototype.md) when experimentation could meaningfully inform the decision.

## Converge

Recommend an approach and explain the trade-offs. Reconsider the design as a whole, looking for contradictions, unnecessary complexity and opportunities to simplify.

Resolve routine implementation choices independently. Reach agreement on consequential product, domain and architectural decisions before proceeding.

Make assumptions, remaining uncertainties and deliberately deferred decisions explicit.

## Capture the design

Record decisions and their rationale where future contributors will look for them. Update existing documentation or create a dedicated design document when the complexity, longevity or consequences warrant it.

When asked to design, conclude with the proposal and its rationale. When implementation is in scope, proceed once the consequential decisions are settled and the intended behavior is clear enough to test.
