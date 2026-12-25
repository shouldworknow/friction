import { openKingfisher } from "../../integrations/kingfisher.ts";
import { redactSession, redactionVersion } from "../../operations/redaction/session.ts";

type Session = Parameters<typeof redactSession>[0];
type Masked = Awaited<ReturnType<typeof redactSession>>["fields"][number];

function result({ preview, redactions }: Masked) {
  // A mask can have several reasons. Count the location once and check all metadata.
  const locations = new Map<string, { at: string; start: number; end: number; reason: string }>();
  for (const { possible, at, keyIndex, start, end, reason } of redactions) {
    if (possible)
      locations.set(JSON.stringify([at, keyIndex, start, end]), { at, start, end, reason });
  }
  return {
    output: preview,
    detection: { possible: [...locations.values()], metadata: redactions },
  };
}

export async function scanSessions(sessions: readonly Session[]) {
  await using scanner = await openKingfisher();
  const results = [];
  for (const inputs of sessions) {
    const { fields } = await redactSession(inputs, scanner.detect);
    results.push(fields.map(result));
  }
  return { version: `Friction v${redactionVersion} / Kingfisher ${scanner.version}`, results };
}
