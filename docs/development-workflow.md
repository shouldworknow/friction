# Development workflow

This workflow describes how we intend developers and coding agents to collaborate, verify changes and integrate them into Friction, putting our [engineering principles](engineering.md) into practice. See the [development guide](development.md), [CI workflow](../.github/workflows/verify.yml) and [GitHub configuration](../infrastructure/github/README.md) for what is enforced today.

## Organizing work

Give each task a clear owner, an intended outcome and a way to verify it.

Use GitHub Issues for substantial or multi-session work and for any task an agent takes on without ongoing human direction. Small, interactive changes can go straight to a pull request.

Keep enough context in the issue or pull request for someone else to continue without the original conversation. At handoff, summarize progress, verification results and open questions.

Document decisions that outlive the task in the repository. Record development friction worth revisiting as [observations](observations/).

Ignore unsolicited contributions by default. Require explicit maintainer approval before running agents or CI on external contributions. Keep untrusted content isolated from privileged operations.

## Managing changes

Every change to `main` goes through a pull request. Give each pull request one independently reviewable and verifiable outcome. Include relevant tests and documentation.

Write pull request descriptions for maintainers deciding whether to merge and future developers trying to understand the change. The description becomes the default squash commit message.

Explain the problem, what changes and why consequential decisions were made. Highlight relevant trade-offs, risks and limitations. Summarize complex changes when it helps readers assess them. Include verification evidence when it provides meaningful insight into the effectiveness of the change.

Omit routine check results and accounts of the work performed. Put temporary status in comments. Keep the description accurate as the change evolves.

Prefer independent pull requests. For dependent changes, use GitHub’s native stacks. Give each stack one owner and prefer `gh stack` for managing it.

Keep the primary checkout on `main`. Use the agent’s native worktree support or Git for concurrent local tasks. Keep a stack in one worktree by default. In the cloud, use the checkout provided by the platform.

Use [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) for commits and [PR titles](development.md#commit-and-open-a-pull-request), including drafts. The title becomes the default squash commit title. Reserve `wip:`, `fixup!` and `squash!` for local checkpoints.

Commit incrementally, using temporary checkpoints as needed. Push meaningful progress and open draft pull requests early when useful for review or handoff.

Rewrite only branches you own. Coordinate with anyone working on them, protect against overwriting remote changes and stop if you encounter unexpected work.

## Verification

Share [verification](../.agents/skills/verification/SKILL.md) commands across development environments and CI. During development, select affected checks automatically and expand the scope as risk warrants.

Keep pre-commit hooks and draft checks fast. Run the full deterministic suite when a pull request is ready for review. Verify each layer of a stack against its base and the stack as a whole. Check the health of `main` after merging.

Require deterministic tests and [evaluations](../.agents/skills/evaluations/SKILL.md) to pass before merging. Enforce [coverage requirements](development-environment.md#quality-safeguards) on changed code and monitor coverage by area.

Run focused mutation tests during development and on eligible pull request changes. Run broader suites on a schedule.

Run a small set of live model evaluations on relevant trusted changes and broader suites on a schedule or on demand. Set explicit budgets.

Keep model judgments and mutation testing advisory until they reliably identify meaningful regressions.

## Review and integration

Agents can open and update pull requests autonomously within the agreed scope. Disclose verification gaps and close them before integration.

Seek [independent review](../.agents/skills/code-review/SKILL.md) with fresh context for substantial or consequential changes. Resolve routine feedback directly and discuss changes to scope, behavior or architectural direction.

Require [human authorization](technical-findings.md#github-authorization) for every change to `main`. A maintainer can approve individual pull requests, consecutive groups or entire stacks. Approval covers only the selected changes. Substantive revisions require fresh approval of the affected pull request and any pull requests that depend on it.

Keep approval outside the agent’s control, even when it acts under the maintainer’s identity. If the environment cannot enforce this, restrict access and hand off the affected operations.

Developers and agents with permission can queue approved changes in dependency order. Use GitHub’s merge queue to verify the result against the latest `main`. Squash each pull request into one commit.

## Recovery

When `main` breaks, pause unrelated merges and prioritize restoring it. Fix forward when the remedy is clear and low-risk. Otherwise, prefer reverting the responsible change. Follow the usual verification, review and authorization requirements.

Before resuming interrupted work, independently verify its current state and revisit assumptions that may have changed.

Resolve mechanical conflicts directly. Coordinate when changes reflect conflicting intentions, even when Git merges them cleanly.

Use retries to diagnose failures. Fix unreliable checks promptly. Treat quarantine as [weakening a safeguard](#repository-maintenance). Keep reporting results and track the deadline and conditions for reinstatement in an issue.

## Supported environments

Support the full workflow from fresh checkout to verified pull request locally and in Codex Cloud, Claude Code Cloud and Antigravity Remote Agents.

Use the same [development environment](development-environment.md) setup and verification commands across environments and CI.

Regularly verify setup from a clean checkout and periodically exercise the complete workflow on each supported cloud platform.

## Repository maintenance

Maintain Friction as a public repository (`shouldworknow/friction`) under the shared **Should Work Now** GitHub organization.

Use Renovate to group routine dependency updates weekly, handle major upgrades separately and prioritize security updates. Apply the usual verification and integration requirements.

Require explicit acknowledgment of changes to agent guidance, verification tooling and policies. Evaluate changes under the existing rules. Before weakening a safeguard, obtain explicit agreement and submit a separate pull request for individual approval.

Determine required checks and detect changes to safeguards independently of the pull request under review. Authorize changes to repository rules, privileged access and the approval mechanism separately.
