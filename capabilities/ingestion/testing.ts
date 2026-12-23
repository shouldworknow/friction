import { openKingfisher } from "./integrations/kingfisher.ts";

// Compile native rules on a cold machine outside individual test deadlines.
// Each runtime still opens and closes its own scanner when it imports.
export async function prepareScanner() {
  await using scanner = await openKingfisher();
  await scanner.detect("Test scanner readiness");
}
