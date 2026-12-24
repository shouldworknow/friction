# Forced colors and screenshots exposed test environment failures

Adding a forced-colors run and reference screenshots to the story tests
turned up failures that had nothing to do with the components.

- **Forced colors went missing.** Now and then a story file's frame matched
  `(forced-colors: active)` yet painted its themed colors, so its screenshot
  and style checks saw the dark theme. Emulating forced colors again from the
  server before each file applies them every time.
- **Story files share a page.** Vitest runs files side by side in frames of
  one page, which share its focus. Story files now run one at a time, at the
  cost of about six seconds. This is a precaution: a flaky screenshot first
  blamed on it turned out to be the missing forced colors, and an independent
  review saw no failures across ten parallel runs.
- **axe misread contrast.** Under forced colors, axe reads Chromium's
  unforced `-webkit-text-fill-color` and reports text that isn't painted. The
  forced-colors run skips axe's contrast rule. The light and dark runs keep it.

When a story fails in only one run, compare its actual screenshot with the
reference before suspecting the component. Diffs land in `.vitest/attachments`,
which keeps those of earlier runs, so check that they are recent.
