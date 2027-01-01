# Static checks break web tests that run beside them

To save time, we ran `vp run check:static` while the unit tests ran. All 72
tests in `interfaces/web/pages.test.ts` that start the built pages failed within
milliseconds, because `interfaces/web/dist/client/assets` was missing. The file
passed on its own straight after.

`check:static` starts with `prepare`, which builds the pages again even when
nothing changed. Vite empties `dist` first, so a test file that starts meanwhile
finds no pages. Two test runs that both find the pages out of date collide too:
Vite refuses the second build.

The failures look like a broken change, and name every test but the cause only
once. Until this changes, run the static checks before or after the web tests.
Building into another directory and then replacing `dist` might remove the risk.
