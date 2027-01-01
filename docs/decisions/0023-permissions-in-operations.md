# 23. Check permissions where the work happens

**Status:** Accepted, 2027-01-01

## Context

Friction [owns authorization](0011-local-and-hosted.md) locally and hosted. Until now, an interface asked for a permission for each action and handed it to the operation, which checked only that it was the right one. So the code that called an operation also decided that it was allowed, and had to know which other permissions the operation needed inside. Larger operations took several, and had to check that all were for the same Workspace.

We could instead give one permission several actions, or adopt a policy engine. The first still leaves the choice to the interface. The second suits rules that Friction doesn't have yet, because its only developer may do everything.

## Decision

Interfaces say who is asking, and operations check what they may do. Access issues an identity for one request: the developer, the developer at work in one Workspace, or an agent that reads through its grant. One [policy](../../capabilities/access/core/policy.ts) lists what each may do.

An operation that calls others leaves each to check its own part. If a refusal halfway would leave something half done, it checks everything first.

## Consequences

- An interface can't pick the wrong permission, and an operation that gets the developer at work in one Workspace can't mix it with another.
- An identity carries everything that its caller may do, so an operation that gets one could do more than its name says. Before, a permission for one action was refused for any other, by the compiler and again at runtime. An agent's identity still can't be used as the developer's.
- An operation still takes the kind of caller it was written for, so the developer and an agent use different ones to read the same Records.
- Roles in a hosted Friction, such as who may [start an analyst](0021-saved-investigations.md), belong in the policy. Revisit its form when a rule depends on more than the kind of caller, such as who started an Investigation.
- This covers who uses Friction. What an agent under investigation may do in a System has [its own policy](0007-action-permissions.md).
