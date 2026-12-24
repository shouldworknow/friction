// Compares as the palette's own filter does, so whatever it keeps shows why:
// ignoring case, accents and punctuation.
const collator = new Intl.Collator(undefined, {
  usage: "search",
  sensitivity: "base",
  ignorePunctuation: true,
});

/** Where the query first appears in the text, as the start and end of that part, or null. */
export function firstMatch(text: string, query: string): [number, number] | null {
  const sought = query.trim();
  if (sought === "") return null;
  for (let at = 0; at + sought.length <= text.length; at += 1) {
    const end = at + sought.length;
    if (collator.compare(text.slice(at, end), sought) === 0) return [at, end];
  }
  return null;
}
