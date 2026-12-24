# 7. Check permissions before each Action

**Status:** Accepted, 2026-12-19

## Context

An agent under investigation acts on a real System. Permissions can change during a Run. Hiding a restricted tool would also hide a useful Finding, such as an agent choosing `delete_issue` when it meant `archive_issue`. Simulating a response would invent Feedback.

## Decision

Require a permission policy for each environment and check it, with current credentials, before every Action. A Scenario can narrow access. Repository configuration can restrict it but never grant it. Keep restricted Actions visible to the agent. When Friction blocks one, say so and let the agent continue.

## Consequences

- Revoking access takes effect during a Run.
- We can observe attempts at restricted Actions.
- Records must keep Friction's interventions separate from the System's Feedback, or the Experience is misread.
