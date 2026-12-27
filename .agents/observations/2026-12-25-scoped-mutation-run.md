# Full coverage hid a wrong turn, and only a scoped mutation run showed it

The Claude Code session reader had no uncovered statements. Mutation
testing still found untested rules about interruptions and unanswered
calls. A test for one of them showed a real defect: the rest of an
interrupted response became an extra turn.

The result almost didn't arrive. Every mutant ran 38 test files, some of
which start an app and a database, and the run hit its 15-minute limit
without a report. A temporary Vitest config with only the reader's own
tests, passed with `--runner-config`, gave the report for all its files in
under 90 seconds.

For code with its own fast tests, run mutation testing on those first. It
can report a mutant that only a wider test would catch, so check each
survivor before adding a test. A supported way to choose the test files
would remove the need for a temporary config.

Breaking a few rules by hand did as much for a refactor of most of the codebase.
All tests passed and coverage had grown, yet reviewers who switched off one
safeguard at a time found four that no test noticed. A refactor had split one
check into two and the test reached only the first. Nothing tested that the
running server keeps the browser's analysts away from its own files. When a
change moves a safeguard, switching it off once shows whether its test moved
along.
