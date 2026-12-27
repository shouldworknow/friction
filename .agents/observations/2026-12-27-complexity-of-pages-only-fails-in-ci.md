# CI refused five page components that every documented local check passed

The browser tests run the built pages, so coverage never sees the components
in `interfaces/web/src`. The complexity check treats what coverage can't see
as untested and refuses a function with more than four branches. It needs a
coverage report, so it runs only in `verify` and at the end of CI. The checks
that development.md asks for before a push don't include it.

Five components of the Investigation pages failed there, after every check we
had run locally passed. Splitting them made them easier to read, so the rule helped.
Hearing of it late didn't.

An empty report gives the same answer for the pages in seconds: write `{}` to
`coverage/coverage-final.json` and run `vp run check:complexity`. It lists
well-tested functions too, so read only the lines under `interfaces/web/src`.
A lint limit of four for that folder would say it in the editor.
