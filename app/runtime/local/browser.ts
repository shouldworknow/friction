import { spawn } from "node:child_process";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { Effect } from "effect";
import { createPrivateFile } from "./private-files.ts";

const opener = process.platform === "darwin" ? "open" : "xdg-open";

const launch = (file: string) =>
  Effect.callback<void>((resume) => {
    const browser = spawn(opener, [file], { detached: true, stdio: "ignore" });
    const done = () => {
      browser.unref();
      resume(Effect.void);
    };
    browser.once("spawn", done);
    browser.once("error", done);
  });

const leadingTo = (link: string) =>
  `<!doctype html><title>Opening Friction</title><meta http-equiv="refresh" content="0;url=${link}">`;

/**
 * Opens a link that lets a browser in. Other users can see what a program was started with, so the
 * browser gets a private file that leads to the link. The CLI also prints it, in case none opens.
 */
export const openInBrowser = (dataRoot: string) => (link: string) => {
  const file = join(dataRoot, "open.html");
  return Effect.sync(() => {
    rmSync(file, { force: true });
    createPrivateFile(file, leadingTo(link));
  }).pipe(
    Effect.andThen(launch(file)),
    Effect.catchDefect(() => Effect.void),
  );
};
