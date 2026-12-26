import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Result } from "effect";
import { expect, test } from "vite-plus/test";
import { ScannerError } from "../../integrations/kingfisher.ts";
import { formats } from "../prepare.ts";
import { sessionsEverywhere } from "./everywhere.ts";

test("a scanner that can't start says what to check, even without sessions", async () => {
  using home = mkdtempDisposableSync(join(tmpdir(), "friction-home-"));
  const { list } = sessionsEverywhere(formats, async () => {
    throw new ScannerError("private-error");
  });

  const listed = await list({ claude: home.path, codex: home.path }, "");

  expect(Result.getOrElse(listed, ({ message }) => message)).toBe(
    "Credential inspection failed. Check the Kingfisher installation and retry.",
  );
});
