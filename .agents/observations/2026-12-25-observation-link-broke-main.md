# A link between observations broke main

A pull request added an observation that linked to an older one. While it
was open, another pull request retired the older observation. Each passed
its checks alone. The first one's checks then ran on the combined result
and failed on the broken link, nine minutes after it had been merged.
`main` failed its documentation check until the link was removed.

Local verification had run against `main` as it was before the retirement,
and was not repeated when `main` moved again.

The [reflection skill](../skills/reflection/SKILL.md) asks to link related
observations and to remove resolved ones, so each such link breaks when its
target is retired. `main` has no required checks, so a merge does not wait
for them.

Describe a related observation in words instead of linking to it. Before
merging, wait for the checks that ran on the latest `main`.
