import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

/** The design system package, which the export reads. */
export const root = join(import.meta.dirname, "..");

/** Files to write, by their path in the export. */
export type Files = ReadonlyMap<string, string | Uint8Array>;

/** Replaces a directory with these files, over a copy of the written content. */
export async function write(directory: string, files: Files): Promise<void> {
  await rm(directory, { recursive: true, force: true });
  await cp(join(import.meta.dirname, "content"), join(directory, "project"), { recursive: true });
  for (const [path, content] of files) {
    const file = join(directory, path);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, content);
  }
}
