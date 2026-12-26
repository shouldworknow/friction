import { expect, test } from "vite-plus/test";
import { pairedOnPage, withoutPartedPair } from "./record-page.ts";
import type { Selection } from "./records.ts";
import { recordRef, SourceId } from "./source.ts";

const sourceId = SourceId.make("src_0ea2a176-c725-43fc-9d79-eab51264b182");
const ref = (position: number) => recordRef(sourceId, position);

type Entry = Selection["selected"][number];

function half(kind: "action" | "feedback", position: number, counterpart: number): Entry {
  const call = { server: "tracker", tool: "get_issue", status: "completed" as const };
  const item = { sourceId, position, turn: 1, kind, ref: ref(position), ...call };
  return { type: "found", matched: true, item: { ...item, counterpartRef: ref(counterpart) } };
}

const request: Entry = {
  type: "found",
  matched: true,
  item: { sourceId, position: 1, turn: 1, kind: "request", ref: ref(1) },
};
const call = (action: number, feedback: number) =>
  [half("action", action, feedback), half("feedback", feedback, action)] as const;

test("a call is paired on a page when its two halves sit side by side, in either order", () => {
  const [action, feedback] = call(2, 3);

  expect([...pairedOnPage([request, action, feedback])]).toEqual([ref(2), ref(3)]);
  expect([...pairedOnPage([feedback, action])]).toEqual([ref(3), ref(2)]);
});

test("halves of different calls side by side are not paired", () => {
  const [first, firstFeedback] = call(2, 5);
  const [second, secondFeedback] = call(3, 4);

  expect([...pairedOnPage([first, second])]).toEqual([]);
  expect([...pairedOnPage([first, second, secondFeedback, firstFeedback])]).toEqual([
    ref(3),
    ref(4),
  ]);
  expect([...pairedOnPage([first, { type: "unavailable", ref: ref(9) }])]).toEqual([]);
});

test("a page cut between the halves of a pair ends before the pair", () => {
  const [action, feedback] = call(2, 3);

  expect(withoutPartedPair([request, action, feedback], 2)).toBe(1);
  expect(withoutPartedPair([request, action, feedback], 3)).toBe(3);
  expect(withoutPartedPair([request, action, feedback], 1)).toBe(1);
});

test("a page keeps its only Record even when the cut parts a pair", () => {
  const [action, feedback] = call(2, 3);

  expect(withoutPartedPair([action, feedback], 1)).toBe(1);
});
