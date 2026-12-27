# The evaluation counts an analyst that ran out of time as a failure

`stoppedByCommand` in `evals/investigation/analyst.ts` recognizes an analyst
that reached the command's six minutes by the failure `AnalystStopped`. The
server reports that limit as `AnalystTimedOut`, so the check never matches.
The trial then throws "The Analysis failed" instead of recording that it ran
out of time.

Found by reading, while preparing an evaluation. None of our analyses reached
the limit, so nothing measured so far is wrong. A slow model or a large case
would show it.

Comparing with `AnalystTimedOut` should fix it. A test in which the server
answers with that failure would keep the two names together.
