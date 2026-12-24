# Gradients drew differently from run to run

The mole's scenes shaded its muzzle with a linear gradient. Their screenshots
failed on about half the runs, by a few dozen pixels on the muzzle, and which
stories failed changed from run to run. A story run on its own drew the same
every time but differed from one drawn after other stories, so the browser's
state, not the scene, decided the result. A bare page in a fresh browser was
stable, which made the cause hard to see.

Ruling things out in the test harness itself found it. Swapping the fur
texture's `opacity` for `stroke-opacity` changed nothing. Hiding the gradient
made three runs in a row pass. Painting the stops directly, rather than
through `currentColor`, failed as before, so the gradient itself was the
cause.

Six overlapping translucent bands now give the same fade, each a step further
along and opaque enough that k of them add up to k/6. At six times zoom
they're hard to tell from the gradient. A unit test keeps gradients out of
the scenes, along with colors outside the theme and colors with no
forced-colors treatment. Then the full suite and repeated runs of the scene
stories passed.

Two process lessons. `vp test run --update` with a path updated every story in
two of three tries, so a baseline could come from a full run and then fail in a narrower
one. And a threshold wouldn't have been the right fix: the comparison is
strict on purpose, and loosening it would have hidden faint changes elsewhere.

A mask did the same later that day. The scroll area fades its edges with a
gradient `mask-image`, and the command palette's icons drew a shade or two
apart, by 1 to 4 of 255 levels, whenever the palette ran with other files, but
never on its own. Waiting for it to settle changed nothing. The mask now
applies only while there's more to scroll, since there's nothing to fade
otherwise. Scroll areas that do overflow, still masked, passed repeated and
full runs. If they start to vary, suspect the mask first.

The next day a story with neither failed CI twice, once on `main`: one pixel
on the focus ring beside a secret field's buttons, in forced colors. Alone
and with its neighbors it passed every time. Varying the frames between its
focus, click and capture reproduced that pixel in 2 of about 400 captures, and
smaller differences in about a third. Chromium had repainted only part of the
page, which draws some edges slightly differently. After a full repaint, the
captures agreed with each other and differed from the reference, which had
been saved from a partial repaint.

Each story is now repainted in full before its screenshot, which changed two
references: this one, and an icon in the command palette. The gradient and
the mask may have varied for the same reason, but neither has been tried again.

Refreshing the palette's reference caught its text cursor between blinks, and
5 of 12 runs then failed. Playwright hides the cursor with a color, which
forced colors override. It no longer blinks there.
