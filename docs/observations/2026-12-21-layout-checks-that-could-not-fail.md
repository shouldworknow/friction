# Layout checks in stories that could not fail

A story meant to show that an external link's arrow never wraps onto a line
alone passed both with and without the fix. Its play function resized one
container through a range of widths and measured after each change, but the
container kept its first width, so every measurement came from the same
layout. Only removing the fix and seeing the test still pass revealed it.
Rendering a container at each width up front, then measuring them all,
failed on the original markup and passed once the fix worked. The first fix,
a word joiner before the arrow, didn't work either, which only that test
showed. A probe page in Playwright compared the alternatives quickly.

Separately, Chromium restyles some changes a frame after they reach the DOM:
a row matched by `:has()` once a checkbox inside it is checked, a Base UI
checkbox's partly checked state, and a sort icon shown by an ancestor's
attribute. Reading a computed style straight after the change sees the old
value; waiting with `settled()` sees the new one. People never notice.

When a story checks layout or computed style, break the behaviour once and
see the story fail before trusting it.
