# Screenshot comparisons that missed faint changes

Reference screenshots that no longer matched their stories kept passing. A
disabled primary Button's reference still showed the gray of the near-black
accent it had before aubergine, and Badge references still showed bordered
badges after they became tinted. Vitest's pixelmatch comparison treats pixels
within a color distance of 0.1 as equal, which covers a faint tint, a quiet
line and a faded fill: the changes a visual polish is made of. An independent
review noticed them by eye. A threshold of 0.01 caught every stale reference
and stayed stable over repeated runs, since rendering in the container and CI
is deterministic.

Separately, the filter bar's story failed only from a cold cache: it clicked a
menu item while the menu was still opening, which the menu ignores. Adding a
probe hid the failure, since its delay was enough. Clearing the caches
reproduced it every second run; waiting for the menu to settle fixed it.

When a story fails intermittently, rerun it from a cold cache before calling
it flaky.
