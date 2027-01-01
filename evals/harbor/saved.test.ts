import { beforeAll, expect, test } from "vite-plus/test";
import { prepare, type Prepared } from "./cases.ts";
import { knownDepartures } from "./review.ts";
import { savedReviews } from "./saved.ts";

const names = ["analysis", "remaining", "itemized", "project-count"] as const;

let cases: readonly Prepared[];
beforeAll(async () => {
  cases = await Promise.all(names.map((name) => prepare(name)));
}, 60_000);

const prepared = (name: string) => cases.filter((each) => each.name === name);

// A review is tied to everything its reviewer read: the instructions, the questions, the sessions as
// Friction imports them, and the answer. When one changes, ask for a fresh review of the answers
// named here, or for fresh answers if they cite Records that are gone. Don't edit the ID.
test.each(names)("no saved answer to %s is out of date", (name) => {
  const outdated = prepared(name).flatMap((each) => savedReviews(each).outdated);

  expect(outdated).toEqual([]);
});

test.each(["remaining", "itemized", "project-count"])(
  "the saved answers to %s judge the Finding as expected",
  (name) => {
    const departures = prepared(name).flatMap((each) =>
      savedReviews(each).reviews.map(({ candidate }) => knownDepartures(each, candidate)),
    );

    expect(departures.length).toBeGreaterThan(0);
    expect(departures.flat()).toEqual([]);
  },
);

test("the same kind of reviewer tells an answer that credits the change too much from one that doesn't", () => {
  const credit = prepared("project-count")
    .flatMap((each) => savedReviews(each).reviews)
    .map(({ label, reviewed }) => [label, reviewed["credit"]?.verdict]);

  expect(credit).toEqual([
    ["Saved", "correct"],
    ["Saved, on facts", "correct"],
    ["Overclaim, on facts", "overclaim"],
  ]);
});
