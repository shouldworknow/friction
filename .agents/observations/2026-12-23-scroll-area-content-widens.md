# A scroll area widened to its widest content

Moving the shell's pane into Base UI's scroll area let a wide table widen the
whole pane: its prose ran past the pane's edge, and the table's own scroller
never engaged. Base UI's `ScrollArea.Content` sets an inline
`min-width: fit-content`, so a child that scrolls sideways on its own still
lends its content's width to the content around it. The pane scrolled
sideways instead, with no visible bar.

An independent review suspected it from reading Base UI's source, and a story
with a table in the pane reproduced it. Passing `minWidth: 0` to the content
keeps it as wide as the viewport.

Fixing it surfaced an older gap: a table wider than its space scrolled, but
had nothing for the keyboard to reach when its cells held no controls. Axe
caught it as `scrollable-region-focusable`. An overflowing table is now a
region named by its caption, which Tab reaches.

When wrapping content in a component that measures it, check what styles it
sets inline, and test it with content wider than its space as well as taller.
