# Warm caches hid that a first import takes most of a minute

The web app's import dialog passed its unit and browser tests, and a
walk through every page over sample data. Then I ran the real server
with an empty home directory. The dialog showed grey bars for 40
seconds, because the credential scanner compiles its rules the first
time it starts on a computer and keeps them in `~/.cache/kingfisher`.
Later starts took 0.7 seconds.

The tests couldn't show it. They call `prepareScanner` first, so that
the compilation doesn't count toward a test's deadline, and they run
where the cache is already warm. `friction import` in the terminal had
the same wait, and nobody had recorded it.

Friction now starts the scanner with the server, and the dialog says
why it's slow. The wider lesson is to try a new flow once as a new
developer would: the real server, an empty home and no caches. Here
that took one script and about a minute.
