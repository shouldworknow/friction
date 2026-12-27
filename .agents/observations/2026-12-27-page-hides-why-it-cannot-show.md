# A page can't say that this version can't read what was saved

The web application has words for an Investigation or a Record that this version
of Friction can't read. Pages that only read never show them. The page says that
it couldn't be shown and that Friction may have stopped or restarted. The server
logs nothing, because it counts the failure as explained.

We saw this on a development server after replacing a saved Finding with one
that this version doesn't know. The CLI shows its words for the same failure:
update Friction, or delete the Investigation.

Someone who goes back to an older version would look for the cause in the wrong
place. Reading could answer with a problem, as changing something does, or the
page could show the message that the server already sends it.
