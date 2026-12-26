# 20. Let reviewed improvements merge without a person

**Status:** Accepted, 2026-12-26. Supersedes [decision 12](0012-merge-approval.md).

## Context

Agents write nearly all of Friction's code, and features erode its design faster than one person can review repairs. [Decision 12](0012-merge-approval.md) had a person authorize every change to `main` and allowed delegating some of it later. Waiting for a person would limit improvements to a few a day.

Requiring approvals on GitHub would mean giving agents their own account, because nobody can approve a pull request opened under their own name. That is more setup than a first version needs.

## Decision

A person authorizes every change to `main`, except small [improvements](../../.agents/playbooks/improve.md) that keep behavior the same. For those, a [GitHub workflow](../../.github/workflows/improvements.yml) waits for CI and has a fresh Claude review the change. If the review accepts it, the workflow approves the pull request and adds it to the merge queue.

A change to [protected files](../../tools/checks/protected-files.ts), such as migrations, access, masking, CI or agent guidance, always waits for a person. So does one the review rejects. Agents never approve or merge an improvement themselves.

## Consequences

- Improvements can follow each other without a person. Features still need one.
- The workflow runs from `main` and never runs the pull request's code. The reviewer can only read, and the token that merges is in a separate job.
- Any workflow in the repository can approve a pull request once this is set up, not only this one.
- GitHub doesn't enforce any of this. Agents act through the maintainer's account, so instructions are all that stop one from merging. A separate account for agents, with approval required on `main`, would enforce it.
- With that account, something other than GitHub's built-in bot must approve, because an agent could push a workflow that approves as the bot.
- A reviewer that only reads can miss what running the code would show. Revisit this if a merged improvement has to be reverted.
