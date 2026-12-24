# Stories run alone reported no coverage

While splitting CI's tests across jobs, one job per theme looked natural. Run
from the root, `vp test run --project dark --coverage` passed its stories,
wrote an empty coverage report and passed the thresholds without a warning.

An independent review found the cause in Vitest: `--project` replaces the root
that coverage patterns match against with the selected projects' roots. In the
design system's directory, `foundations/**` matches nothing, and an empty
report has no percentages to fall below a threshold. The first explanation,
that stories needed unit tests beside them, came from a run that also selected
the unit tests and happened to match against their root first.

CI uses `--shard` instead, which leaves the root alone. On a sample of 16 test
files, the merged coverage of two shards matched a single run for all 375
files.

When splitting or filtering tests, open the coverage report before trusting a
pass, since an empty one passes like a good one.
