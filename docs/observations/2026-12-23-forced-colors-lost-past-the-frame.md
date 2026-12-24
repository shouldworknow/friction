# Forced colors lost past the frame

Renaming two text styles left the forced-colors screenshots of the color
roles and typography pages showing the dark theme. The tests passed, because
the references had been updated to match, and computed styles and
`matchMedia` still reported forced colors.

The new heading styles gave those pages a fractional height, such as
976.16px. The setup sized a tall story's frame to `scrollHeight`, which
rounds down, so the capture reached part of a pixel past the frame. Chromium
then captured without forced colors, for that screenshot and every later one
in the file, and applying them again didn't help. Capturing an element by
itself before that point came out forced, which is how the cause was
isolated.

Tall frames now take the rounded-up height of the story, and a magenta probe
captured after each forced screenshot fails the test if forced colors were
lost. An independent review caught the problem by comparing every forced
reference with its dark one; only these two matched.

When updating screenshots, look at each changed forced one: a plausible image
in the wrong theme passes every other check.
