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

Under CPU load it failed in three of six runs, which made it traceable. The
panel wasn't still growing: its transition had finished, but Base UI still
held it at its measured height, rounded down to 28px, until a React update
released it to `auto` a frame or more later. `settled()` waited only for
transitions. Waiting a frame more after them still failed once in eight runs,
since the release starts no transition. `settled()` now also waits until no
panel is held at a measured size, and passed ten runs of Disclosure and
Record under the same load, then the full suite.
