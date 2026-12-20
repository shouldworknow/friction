# A failing story check hung the test run

Story tests stalled with no output and no CPU use, rather than failing. Two
checks failed inside `waitFor` from `storybook/test`: one compared a whole
`CSSStyleDeclaration` with `toMatchObject`, the other a string. Instead of
timing out after a second, each run hung until it was killed, so the only
evidence was a run that never ended. Bisecting the change against the last
commit found the stories, and replacing `waitFor` with a plain assertion
turned the hang into a readable failure.

Computed-style checks in stories now wait for transitions with `settled()`,
then assert once on plain strings from `computedStyle()`. Even with reduced
motion, a transition reports its starting value until the next frame. Vitest's
default timeouts didn't fire, so run story tests under a time limit when
debugging them.
