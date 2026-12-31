export function fillPage<Item>(
  [first, ...rest]: readonly [Item, ...Item[]],
  maxBytes: number,
): [Item, ...Item[]] {
  // An item over the limit gets a page of its own, or reading could never move past it.
  const page: [Item, ...Item[]] = [first];
  let bytes = Buffer.byteLength(JSON.stringify(first));
  for (const item of rest) {
    bytes += Buffer.byteLength(JSON.stringify(item));
    if (bytes > maxBytes) break;
    page.push(item);
  }
  return page;
}

const maxBatchLength = 256;

/**
 * Splits items so that working through them holds little in memory at once. An item over the limit
 * gets a batch of its own, and a batch of small items ends at 256.
 */
export function* batches<Item>(
  items: Iterable<Item>,
  sizeOf: (item: Item) => number,
  maxSize: number,
) {
  let batch: Item[] = [];
  let batchSize = 0;
  for (const item of items) {
    const size = sizeOf(item);
    const isFull = batch.length === maxBatchLength || batchSize + size > maxSize;
    if (batch.length > 0 && isFull) {
      yield batch;
      batch = [];
      batchSize = 0;
    }
    batch.push(item);
    batchSize += size;
  }
  if (batch.length > 0) yield batch;
}
