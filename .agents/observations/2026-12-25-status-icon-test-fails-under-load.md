# The Status icon test failed once in a full run and passed alone

While verifying a change to the MCP tools, `vp test run --coverage` failed on
`Active Icon Turns Once Then Rests` in the dark project of
`foundations/design-system/src/components/status/Status.behavior.stories.tsx`.
The change touched nothing under `foundations/`.

The test waits for the icon's animations to finish, then expects
`transform: none`. It received `matrix(1, 0, 0, 1, 0, 0)`, the identity
transform, which is what a finished turn looks like before the browser
clears it.

The full runs before and after it passed this test, and so did three runs of
the file alone, 15 tests each. One failure in six runs is all the evidence
there is.

A failed run writes no coverage report, so the complexity check that follows
can't run either. One flaky test cost a second full run of about nine
minutes.

The likely cause is that `finished` resolves a frame before the computed
style settles when the machine is busy. Waiting for the style with
`waitFor`, or accepting the identity matrix, would remove the race. Neither
was tried.
