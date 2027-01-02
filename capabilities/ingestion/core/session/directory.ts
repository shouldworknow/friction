/** Where a format says its session started, within the first `lines` of the transcript. */
export type StartDirectory = {
  lines: number;
  read: (line: string) => string | undefined;
};

export function directoryIn(jsonl: string, { lines, read }: StartDirectory) {
  for (const line of jsonl.split("\n", lines)) {
    const directory = read(line);
    if (directory !== undefined) return directory;
  }
  return undefined;
}
