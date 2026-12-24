export function fillPage<Item>(items: readonly Item[], maxBytes: number) {
  const page: Item[] = [];
  let bytes = 0;
  for (const item of items) {
    bytes += Buffer.byteLength(JSON.stringify(item));
    // An item over the limit gets a page of its own, or reading could never move past it.
    if (page.length && bytes > maxBytes) break;
    page.push(item);
  }
  return page;
}
