# 12. Keep merge approval outside the agent's reach

**Status:** Superseded by [decision 20](0020-improvements-merge-after-review.md), 2026-12-26. Accepted, 2026-12-19.

## Context

Protection has to hold even if an agent tries to get around it. Agents open pull requests under the maintainer's identity. One with a reviewer's credentials can [approve pending deployments](https://docs.github.com/en/rest/actions/workflow-runs#review-pending-deployments-for-a-workflow-run) without a person. In a stack, [deploying one pull request can satisfy the requirement for those below it](https://docs.github.com/en/pull-requests/reference/stacked-pull-requests#branch-protections-and-required-checks), and the final result can hide a change to a lower one.

## Decision

A person authorizes every change to `main`, with credentials no agent can reach. Each approval covers one exact pull request and those it depends on. We may delegate some of these approvals once agents and checks have earned it.

## Consequences

- Agents can prepare and update pull requests freely, and merge them once approved.
- A changed dependency invalidates the approvals above it. A partly landed stack needs approval again unless there is a trusted record of what merged.
- Checks must succeed on the exact commit being merged. Skipped and neutral results don't count.
- How to enforce this is open. A protected environment may be enough, or it may need a separate GitHub App. Before agents merge, test isolation on each agent platform, changes to the safeguards and real merge queues.
