import { readdirSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import { createPrivateFile, readPrivateFile } from "./private-files.ts";

const fileName = (launch: string) => `runtime.${launch}`;

function publishedLaunches(root: string) {
  return readdirSync(root).flatMap((file) => /^runtime\.([a-f0-9]{64})$/.exec(file)?.[1] ?? []);
}

export function findLaunch(root: string, port: number) {
  const [launch, ...others] = publishedLaunches(root);
  if (
    !launch ||
    others.length > 0 ||
    readPrivateFile(join(root, fileName(launch))) !== String(port)
  )
    throw new Error("No matching runtime.");
  return launch;
}

// Call this only while holding the database, because it retires every earlier launch.
export function publishPort(root: string, launch: string, port: number) {
  const file = join(root, fileName(launch));
  const unfinished = `${file}.tmp`;
  createPrivateFile(unfinished, String(port));
  try {
    for (const previous of publishedLaunches(root))
      rmSync(join(root, fileName(previous)), { force: true });
    renameSync(unfinished, file);
  } finally {
    rmSync(unfinished, { force: true });
  }

  // Remove only this launch's file, since a newer launch may already use the same port.
  return () => rmSync(file, { force: true });
}
