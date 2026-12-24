// Matches as the palette's own filter does, so whatever it keeps shows why.
const collator = new Intl.Collator(undefined, {
  usage: "search",
  sensitivity: "base",
  ignorePunctuation: true,
});

export function firstMatch(text: string, query: string): [start: number, end: number] | null {
  const sought = query.trim();
  if (sought === "") return null;
  for (let at = 0; at + sought.length <= text.length; at += 1) {
    const end = at + sought.length;
    if (collator.compare(text.slice(at, end), sought) === 0) return [at, end];
  }
  return null;
}
