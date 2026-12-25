export type DocumentRange = { start: number; end: number };

// Ask about positions in ascending order. Documents that ended are not revisited.
function firstEndingAfter(ranges: DocumentRange[]) {
  let index = 0;
  return (position: number) => {
    let current = ranges[index];
    while (current && current.end <= position) current = ranges[++index];
    return current;
  };
}

export function containingDocument(ranges: DocumentRange[]) {
  const documentAfter = firstEndingAfter(ranges);
  return (position: number) => {
    const document = documentAfter(position);
    return document && document.start <= position ? document : undefined;
  };
}

export function documentSplitter(ranges: DocumentRange[]) {
  const documentAfterStart = firstEndingAfter(ranges);
  const documentAfterEnd = firstEndingAfter(ranges);
  return function splitsDocument(start: number, end: number) {
    const first = documentAfterStart(start);
    if (first && first.start < start) return true;
    const last = documentAfterEnd(end);
    return last !== undefined && last.start < end;
  };
}
