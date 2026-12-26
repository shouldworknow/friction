# 19. Let a browser in with a link that works once

**Status:** Accepted, 2026-12-26

## Context

The web application shows Records that can be private. Any website open in the same browser, and any other user of the computer, can send requests to a local server. Local use shouldn't need [signing in](0011-local-and-hosted.md).

## Decision

`friction open` asks the server for a link, using the developer credential, and opens it. The link works once, within five minutes. In return the browser gets a cookie that works until Friction restarts, like every other credential that Friction sends over HTTP, and for 30 days at most.

Browsers treat everything at `127.0.0.1:4783` as one site, even after another user's server has had the port. They also send a cookie to every server at `127.0.0.1`, whatever its port. In trials, such a server got a cookie, and left a script behind that read Friction's later pages. So each launch puts the pages under a new random name that ends in `.localhost`, which browsers send to the computer itself. They try the IPv6 address `::1` first, so Friction listens there too, and doesn't start if another program already does.

Friction refuses requests from other hosts and origins, and no other page can show it in a frame. Other users can see what a program was started with, so the browser is given a private file that leads to the link.

## Consequences

- There is no sign-in screen. But [decision 11](0011-local-and-hosted.md) asks for one command to start, and opening the browser takes a second one, `friction open`, after each start. `friction serve` prints it. The rest of decision 11 stands.
- A program running as the developer can get in. It could already read the credential and the sessions themselves.
- Addresses are long, and a bookmark stops working after a restart.
- Anything the application keeps in the browser, such as a preference, is gone after a restart too. Keep it on the server.
- `http://127.0.0.1:4783` only says to run `friction open`, because Friction can't tell who is asking.
- Safari finds such names from macOS 26. Before that, Friction needs another browser. We have tried only Chromium. Chrome and Edge are built on it, and Firefox should work too.
- The private file may open in an editor if that's what the computer uses for HTML, and some Linux browsers can't read hidden directories. The printed link works there.
- A hosted Friction needs real accounts.
