# `verify` fails on pull requests for coverage that `main` already lost

`verify` leaves the design system's stories and files out when a pull
request can't affect them. The merge queue measures everything. Without
the design system, branch coverage has settled around the 90% limit:

| Pull request | Branches | `verify` |
| ------------ | -------- | -------- |
| #250         | 90.06%   | passed   |
| #251         | 89.98%   | failed   |
| #252         | 89.94%   | failed   |
| #254         | 89.94%   | failed   |

#254 added a few covered lines and got the same figure as #252. `verify`
passed on `main` right after #252, because that run included the stories.

So a pull request can fail a required check over code it doesn't touch,
and its author has to compare other runs to find that out. Tests for the
least covered code outside the design system would fix today's failure.
Comparing with the merge base would show whose change lowered it.
