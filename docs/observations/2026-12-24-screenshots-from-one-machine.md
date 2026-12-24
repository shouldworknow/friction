# Screenshots made on one machine

The design system's stories passed every screenshot comparison in the cloud
container where they were written, then failed all 192 with text on their
first CI run. Each differed by 1 to 4% of its pixels: the container and the
runner antialiased text differently, though both ran the same Chromium build
with the same bundled fonts. An earlier observation had called rendering in the
container and CI deterministic, but the branch had never run in CI.

Playwright's Docker image reproduced CI's differences pixel for pixel, so it
became the reference: the stories connect to Chromium in the image wherever
screenshots are compared. Its subpixel text then left a few stray pixels in a
story with an opening menu, from run to run, and grayscale text removed them.
Playwright's server ignores a client's browser flags unless started with
`--unsafe`, so the first attempt at grayscale text silently changed nothing.

Starting it with `--unsafe` worked, but an independent review showed what it
opened. Inside a container the server listens beyond the loopback, where it
skips its host and origin checks, so any web page could connect, set the
browser's flags and read the mounted checkout. The image's font configuration
now sets grayscale text instead, the container holds only Playwright, and an
unguessable path keeps others out.

Run a new kind of check in CI before relying on it, and confirm a flag took
effect in its output before judging what it fixes. Treat a local server as
reachable by every page in the browser.
