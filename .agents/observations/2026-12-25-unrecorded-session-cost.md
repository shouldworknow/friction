# I named the wrong cost because I hadn't recorded what each session spent

While comparing analyst prompts I saved each blind review's reported
cost but only the duration of each analyst session. Asked where the
allowance had gone, I said the reviews dominated. Once I saved the cost
of analyst sessions too, each turned out to cost about half a review,
and there had been four times as many of them.

The same gap hid a second surprise. A smaller model cost less than half
as much per session but took almost three times as long, and its drafts
found fewer of the known risks. Price alone would have recommended it.

Save the cost, duration and turn count that a session reports beside
its output from the first run. Claude Code prints all three in its
final `result` event. The candidate generator keeps the trace, so the
figures are there to read, but nothing sums them yet.

The same gap now limits the investigation evaluation. Its analyze
condition calls what `friction analyze` calls, and `analyzeSessions`
returns the Findings without the analyst's trace. The evaluation can
save how long an Analysis took but not its tokens or commands, so the
report cannot say what the two analyst sessions cost beside one
investigator session. `analyze` in `operations/analyze.ts` already
returns the trace. Passing it through to a caller that asks would close
the gap.
