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

// A review is tied to everything its reviewer read: the sessions, the questions and the answer. When
// one of them changes, ask for a fresh review. Don't edit the ID.
test.each(names)("the saved review of %s is still about what it reviewed", (name) => {
  const reviews = prepared(name).flatMap(savedReviews);

  expect(reviews[0]?.label).toBe("Saved");
  expect(reviews.map(({ reviewed }) => Object.keys(reviewed))[0]).toEqual(
    prepared(name).flatMap(({ questions }) => Object.keys(questions)),
  );
});

test.each(names)("the saved answer to %s judges the Finding as expected", (name) => {
  const departures = prepared(name).flatMap((each) =>
    savedReviews(each).flatMap(({ candidate }) => knownDepartures(each, candidate)),
  );

  expect(departures).toEqual([]);
});

test("a reviewer tells an answer that credits the change too much from one that doesn't", () => {
  const credit = prepared("project-count")
    .flatMap(savedReviews)
    .map(({ label, reviewed }) => [label, reviewed["credit"]?.verdict]);

  expect(credit).toEqual([
    ["Saved", "correct"],
    ["Overclaim", "overclaim"],
  ]);
});
