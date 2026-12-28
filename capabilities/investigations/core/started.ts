/** A Source with when its session started, if its Records say so. */
type Dated = { readonly startedAt: string | null };

/** An instant can be written in more than one way, so dates have to be read to compare them. */
const startOf = ({ startedAt }: Dated) => (startedAt === null ? Number.NaN : Date.parse(startedAt));

/**
 * Whether a Source started before the last of these did, or along with it. Such a Source is too
 * early to show what a Change did to a Finding that these show. Without a date it isn't, because it
 * may have started later.
 */
export function startedNoLaterThan(others: readonly Dated[]) {
  const last = Math.max(...others.map(startOf).filter((start) => !Number.isNaN(start)));
  return (source: Dated) => startOf(source) <= last;
}
