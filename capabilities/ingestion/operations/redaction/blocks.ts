import type { Detection } from "../../core/redaction/engine.ts";

export function projectBlocks(blocks: string[], detections: Detection[]) {
  const spans = detections.toSorted((a, b) => a.start - b.start);
  let offset = 0;
  const ranges = blocks.map((block) => {
    const start = offset;
    const end = start + block.length;
    offset = end + 1;
    const matches: Detection[] = [];
    return { start, end, matches };
  });

  let first = 0;
  for (const span of spans) {
    let block = ranges[first];
    while (block && block.end <= span.start) block = ranges[++first];
    for (let i = first; block && block.start < span.end; block = ranges[++i]) {
      const start = Math.max(0, span.start - block.start);
      const end = Math.min(block.end, span.end) - block.start;
      if (end > start) block.matches.push({ ...span, start, end });
    }
  }
  return ranges.map((block) => block.matches);
}
