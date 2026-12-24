import { Schema } from "effect";
import { beforeAll, expect, test } from "vite-plus/test";
import { prepareScanner } from "@friction/ingestion/testing";
import { transcript } from "../testing/imports.ts";
import { openWorkspace } from "../testing/reader.ts";
import { matchedRefs, refs } from "../testing/records.ts";
import { multiServer } from "../testing/sessions.ts";

const longRequest = "a ".repeat(4400) + "🧭";

let read: Awaited<ReturnType<typeof openWorkspace>>["readRecords"];
let turns: ReturnType<typeof turnsOfSixRecords>;

beforeAll(async () => {
  await prepareScanner();
  const workspace = await openWorkspace();
  read = workspace.readRecords;
  turns = turnsOfSixRecords(await workspace.importSession(longTurnsWithCalls()));

  return () => workspace[Symbol.asyncDispose]();
}, 90_000);

/** Two turns, each with a long request, two calls and an answer. */
function longTurnsWithCalls() {
  const [session, firstRequest, firstAnswer, secondRequest, secondAnswer] = transcript(
    longRequest,
    longRequest,
  ).split("\n");
  const calls = multiServer().split("\n").slice(2, 4);
  const callsInSecondTurn = calls.map((call) => call.replace("turn-0", "turn-1"));

  return [
    session,
    firstRequest,
    ...calls,
    firstAnswer,
    secondRequest,
    ...callsInSecondTurn,
    secondAnswer,
  ].join("\n");
}

function turnsOfSixRecords(id: string) {
  const ref = (position: number) => id + ".R" + position;
  return {
    first: [1, 2, 3, 4, 5, 6].map(ref),
    second: [7, 8, 9, 10, 11, 12].map(ref),
    longRequest: ref(7),
    inFirst: ref(3),
    inSecond: ref(9),
    laterInSecond: ref(11),
    missing: ref(42),
  };
}

function citeBothTurns() {
  const { inFirst, inSecond, laterInSecond, missing } = turns;
  return { refs: [inSecond, missing, inFirst, laterInSecond], context: "turn" };
}

test("a page ends early rather than grow too long", async () => {
  const page = await read(citeBothTurns());

  expect(refs(page)).toEqual([...turns.second, turns.missing]);
  expect(matchedRefs(page)).toEqual([turns.inSecond, turns.laterInSecond]);
  expect(page).toMatchObject({ total: 13, matchCount: 3, nextOffset: 7 });
});

test("nextOffset continues with the Records left out", async () => {
  const page = await read({ ...citeBothTurns(), offset: 7 });

  expect(refs(page)).toEqual(turns.first);
  expect(matchedRefs(page)).toEqual([turns.inFirst]);
  expect(page).toMatchObject({ total: 13, matchCount: 3, nextOffset: null });
});

test("an offset past the last Record returns an empty page", async () => {
  const page = await read({ ...citeBothTurns(), offset: 99 });

  expect(page).toEqual({ total: 13, matchCount: 3, nextOffset: null, records: [] });
});

test("an overview shortens long content", async () => {
  const page = await read({ refs: [turns.longRequest], view: "overview" });

  expect(page).toMatchObject({ records: [{ shortened: true }] });
});

const onlyRecord = (page: unknown) =>
  Schema.decodeUnknownSync(
    Schema.Struct({
      records: Schema.Tuple([
        Schema.Struct({
          content: Schema.String,
          contentOffset: Schema.Int,
          nextContentOffset: Schema.optionalKey(Schema.Int),
        }),
      ]),
    }),
  )(page).records[0];

test("nextContentOffset continues long content where it stopped", async () => {
  const citation = { refs: [turns.longRequest] };

  const start = onlyRecord(await read(citation));
  const rest = onlyRecord(await read({ ...citation, contentOffset: start.nextContentOffset }));

  expect(start.content + rest.content).toBe(longRequest);
  expect(rest.contentOffset).toBe(start.content.length);
  expect(rest.nextContentOffset).toBeUndefined();
});
