# A first import in the terminal doesn't say why it's slow

The credential scanner compiles its rules the first time it starts on a
computer, and keeps them in `~/.cache/kingfisher`. With an empty home
directory, the web app's import dialog showed grey bars for 40 seconds.
Later starts took 0.7 seconds.

Friction now starts the scanner with the server, and the web dialog says
that the first time can take a minute. `friction import` in the terminal
had the same wait, and its code still has no such message. Someone who
imports soon after starting the server for the first time could think that
it's stuck. Nobody has measured that wait since the scanner started with
the server.

The CLI could say the same as the dialog while it waits.
