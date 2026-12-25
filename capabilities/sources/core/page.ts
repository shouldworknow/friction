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
