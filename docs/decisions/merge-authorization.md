# Human authorization outside the agent's reach

**Not enforced.** The [workflow](../development-workflow.md#review-and-integration) requires a person to authorize every change to `main`. [GitHub](../../infrastructure/github/README.md) requires a pull request and passing checks, but no approval.

## Why

- An agent with a reviewer's credentials can [approve pending deployments](https://docs.github.com/en/rest/actions/workflow-runs#review-pending-deployments-for-a-workflow-run) without a person. Keep approval credentials where agents can't reach them.
- In a linear stack, [deploying one pull request can satisfy the requirement for those below it](https://docs.github.com/en/pull-requests/reference/stacked-pull-requests#branch-protections-and-required-checks).
- In a simulated stack, the final result hid a change to a lower pull request. Comparing paths, modes and full Git object IDs for each pull request caught it, and approvals survived an unrelated rebase. Stable patch IDs missed a whitespace change.

## Consequences

- Tie each approval to its pull request and the ones it depends on. A changed dependency invalidates the approvals above it.
- Without a trusted record of a merged dependency, a partly landed stack needs approval again.
- Require successful checks on the exact commit being merged. Skipped and neutral results don't count.

## Still open

Is a protected environment enough, or do we need a separate GitHub App? Our GitHub access was read-only, so test isolation on each agent platform, changes to the safeguards themselves and real merge queues before letting agents merge.
