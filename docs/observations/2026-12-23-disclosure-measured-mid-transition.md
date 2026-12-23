# A disclosure was measured before it finished growing

In a full run of the suite, the Disclosure story "Shown and hidden" found 7.7px
beneath its detail where it expects 8px. The change in that run touched only
icons, which don't affect the panel's height, and the story passed in three
runs of its file on its own. So the panel was most likely still growing when
the story measured it, under the load of the whole suite, even after waiting
for `settled()`.

If it fails again, check what `settled()` waits for while the panel's height
transition runs, rather than loosening the comparison.

It failed again the same day, in forced colors this time, during a full
verify of an unrelated color change: 7.7px against 8px, and it passed alone
three times.
