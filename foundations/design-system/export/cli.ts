import { relative, resolve } from "node:path";

import { designSystem } from "./export.ts";
import { root, write } from "./files.ts";

const directory = resolve(root, "export/output");
const files = await designSystem();
await write(directory, files);
process.stdout.write(`Exported ${files.size} files to ${relative(process.cwd(), directory)}\n`);
