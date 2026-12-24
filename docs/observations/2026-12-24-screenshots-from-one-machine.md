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
opened. Inside a container the server listened beyond the loopback, where it
skips its host and origin checks, so any web page could connect, set the
browser's flags and read the mounted checkout. A second review found that the
unguessable path added next protected nothing: the server hands it out to
anyone who asks. Listening on the container's loopback restored its checks,
but a third review showed they still let in any page on localhost, and that
other containers on Docker's default network could use the tunnel each test
session opens to reach the developer's localhost, and through Vite read files
in the checkout. Now a forwarder for the published port passes on only
requests to a secret path, the container has a network of its own, and a
container started otherwise, such as from an older image, is replaced rather
than reused. The image's font configuration sets grayscale text, and the
container holds only Playwright.

Run a new kind of check in CI before relying on it, and confirm a flag took
effect in its output before judging what it fixes. Treat a local server as
reachable by every page in the browser and every container on the machine,
and check what it opens in turn.
