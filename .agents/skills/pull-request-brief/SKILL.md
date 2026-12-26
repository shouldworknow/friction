---
name: pull-request-brief
description: Tell the maintainer in a few lines what a pull request changes and whether it needs them. Use after opening a pull request or changing its behavior, or when asked to brief one.
---

# Pull request brief

Help the maintainer decide in under a minute whether a pull request needs them, without opening the diff. Leave reasons and alternatives to the [description](../../../docs/engineering/development.md#describe-it).

## Hand it over as the author

Start a fresh agent once the pull request is open. Give it only the pull request's link and this skill, so that it doesn't inherit your view of the change. If you can't start one, tell the maintainer that there's no brief.

Fix the flaws that agent reports to you, or tell the maintainer which ones remain and why. When you report that the pull request is ready, repeat the brief. If it needs the maintainer, ask them for exactly what it names. A brief that doesn't need them still isn't [approval to merge](../../../docs/engineering/development.md#get-it-merged).

After pushing a change in behavior or a fix for something the brief names, have a fresh agent update it.

## Read the diff first

1. Get the diff with `git diff` against the merge base. GitHub's pull request API and the commit messages would show you the description. Read the code around the change and any decision it touches.
2. Write down what changes, what would be hard to reverse and what could go wrong.
3. Now read the description and any evidence in the comments. Look for what the description gets wrong, leaves out or plays down. Confirm its claims in the code, or say that they come from the description.

## Decide whether it needs the maintainer

It does if it contains any of these, even when an accepted decision covers the idea:

- A database migration, a change to a saved format or another choice that would be hard to reverse.
- A change to what the MCP tools or the CLI promise.
- A change to permissions or to who can see data.
- A visible design change.
- A check that only they can run.
- A change to agent guidance, a weaker check, a new production dependency or anything else that [needs their agreement](../../../docs/engineering/development.md#protect-the-safeguards).

Otherwise it doesn't. Don't ask for a look just in case.

## Write it

Start with the verdict and the one thing to do. Then use these labels, in this order and only when they apply:

- **What changes:** what is different for someone using or maintaining Friction.
- **Your call:** what the maintainer accepts by saying yes, such as a risk or a trade-off. If one point matters most, put the decision in the verdict and its consequence here.
- **Hard to reverse:** only what this pull request adds.
- **Not tested:** what nobody has tried and would matter if it failed.

Use each label once. Put a single point on the label's line and several points in bullets under it:

```md
<!-- pull-request-brief -->

**Needs you: yes, approve a database migration.**

- **What changes:**
  - PostgreSQL enforces Workspace isolation with row-level security.
  - The server connects as a new restricted role, `friction_app`.
- **Your call:** The new role can't update saved Records, which decision 14 doesn't mention. Masking old Records again would need a way around it.
- **Hard to reverse:** There's no down migration. No saved data is rewritten, so undoing it takes another migration plus query changes.

_Written by an agent that didn't make the change, from commit 9c8a029._
```

- Stay under 150 words. If you have more to say, keep what would most change the maintainer's decision. A cleanup may need only the verdict and one line.
- Name the real thing, such as row-level security, and explain what it means rather than listing files.
- If the description is wrong or leaves something out, say so where it affects the decision.
- For a visible change, show before and after images of the views that changed most. Take them from the [committed screenshots](../../../foundations/design-system/screenshots/) at the merge base and the head commit. If no story covers the view, say so.

Report flaws that the author should fix, such as a missing limit or an unclear message, in your reply to them and leave them out of the brief. If a flaw would change the maintainer's decision, such as a data leak, put it under **Your call** as well.

## Post it

Post the brief as one comment on the pull request. If a comment with the `pull-request-brief` marker exists, edit it instead. Change nothing else, and don't approve or merge.
