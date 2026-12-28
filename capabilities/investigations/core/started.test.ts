import { expect, test } from "vite-plus/test";
import { startedNoLaterThan } from "./started.ts";

const at = (startedAt: string | null) => ({ startedAt });
const last = "2026-12-12T12:00:00.000Z";

test.for([
  { start: "before the last", startedAt: "2026-12-12T11:59:59.999Z", is: true },
  { start: "along with the last", startedAt: last, is: true },
  { start: "after the last", startedAt: "2026-12-12T12:00:00.001Z", is: false },
  { start: "at an unknown time", startedAt: null, is: false },
  // As text, each of these would compare the other way around.
  { start: "before the last, further east", startedAt: "2026-12-12T13:30:00+02:00", is: true },
  { start: "along with the last, further east", startedAt: "2026-12-12T14:00:00+02:00", is: true },
  { start: "after the last, further west", startedAt: "2026-12-12T08:00:00-05:00", is: false },
])("a Source that started $start: $is", ({ startedAt, is }) => {
  // The second one started an hour before the first, though its text sorts after it.
  const others = [at(last), at("2026-12-12T13:00:00+02:00"), at(null)];

  expect(startedNoLaterThan(others)(at(startedAt))).toBe(is);
});

test.for([
  { others: "no others", dated: [] },
  { others: "others without a date", dated: [at(null)] },
])("no Source is too early for $others", ({ dated }) => {
  expect(startedNoLaterThan(dated)(at(last))).toBe(false);
});
