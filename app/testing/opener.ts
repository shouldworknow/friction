import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { vi } from "vite-plus/test";

/** Stands in for the program that opens a browser, and says which file it was given. */
export function fakeOpener(directory: string) {
  const programs = join(directory, "programs");
  const given = join(directory, "opened");
  mkdirSync(programs);
  for (const name of ["open", "xdg-open"]) {
    writeFileSync(join(programs, name), `#!/bin/sh\necho "$@" > '${given}'\n`);
    chmodSync(join(programs, name), 0o755);
  }
  vi.stubEnv("PATH", `${programs}:${process.env["PATH"]}`);

  return () =>
    vi.waitFor(() => {
      const [file = "", ...rest] = readFileSync(given, "utf8").trim().split("\n");
      if (!file || rest.length) throw new Error("Nothing was opened yet.");
      return file;
    });
}
