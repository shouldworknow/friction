# The source list once didn't refresh after an import

`an import that started can't be cancelled, and leaves a person who left where
they are` in `interfaces/web/pages.test.ts` failed once in CI, on a change that
touched neither the import nor the list. After saving ended, the page didn't
load the Sources again within a second. That second is `expect.poll`'s default.
The other waits in the file get fifteen.

A slow machine doesn't explain it. The refresh normally comes ten milliseconds
after the save, and the tests before and after it ran at their usual speed. The
nine CI runs before it passed. So did 800 repeats on another machine, some on a
slowed-down browser with every core busy.

If the refresh was lost rather than late, a person who leaves an import sees a
list without the new Source until they load it again. One explanation fits, but
nothing shows it: a full page load instead of a move within the application
would drop the answer to the save.

Logging the page's requests and navigations when this test fails would settle
it. A longer wait alone could hide a real fault.
