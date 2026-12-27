# A coding agent that ignores SIGTERM can outlive Friction

Friction asks an analyst to stop with SIGTERM, and kills it five seconds later
if it's still there. When Friction itself is stopping, it exits before that
timer runs. An analyst that ignores SIGTERM then keeps working, and keeps
costing, with nobody to read its answer.

A reviewer of the change that saves Investigations noticed this. It was there
before that change. We stopped a real server 38 times, but with a stand-in that
obeys the signal. We don't know whether Codex or Claude Code ever ignore it.

Waiting for the analyst before exiting would close it, at the price of a stop
that can take five seconds. So would starting the analyst so that it ends with
its parent, where the system allows that.
