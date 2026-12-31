import { randomUUID } from "node:crypto";
import { Schema } from "effect";
import { beforeAll, expect, test } from "vite-plus/test";
import { prepareScanner } from "@friction/ingestion/testing";
import { sessionId, transcript } from "../../testing/imports.ts";
import { openWorkspace } from "../../testing/reader.ts";
import { matchedRefs, overlappingCalls, refs } from "../../testing/records.ts";
import { multiServer } from "../../testing/sessions.ts";

const preamble = "a ".repeat(5100);
const endOfPayload = '"Late.Key+":[9007199254740992,9007199254740993]}';

let workspace: Awaited<ReturnType<typeof openWorkspace>>;
let read: (typeof workspace)["readRecords"];
let calls: ReturnType<typeof overlappingCalls>;

beforeAll(async () => {
  await prepareScanner();
  workspace = await openWorkspace();
  read = workspace.readRecords;
  const issueWithLongPayload = multiServer().replace(
    '{"query":"private args"}',
    `{"preamble":"${preamble}",${endOfPayload}`,
  );
  calls = overlappingCalls(await workspace.importSession(issueWithLongPayload));

  return () => workspace[Symbol.asyncDispose]();
}, 90_000);

test("search ignores case and reaches keys that an overview leaves out", async () => {
  const page = await read({ search: "late.key+" });

  expect(page).toMatchObject({
    records: [
      {
        ref: calls.issue.action,
        shortened: true,
        hits: [{ field: "content", excerpt: "Late.Key+" }],
        moreHits: false,
      },
    ],
  });
});

test("interaction context adds the other half of a call that search finds", async () => {
  const page = await read({ search: "late.key+", context: "interaction" });

  expect(refs(page)).toEqual([calls.issue.action, calls.issue.feedback]);
  expect(matchedRefs(page)).toEqual([calls.issue.action]);
  expect(page).toMatchObject({ matchCount: 1, total: 2 });
});

const firstHit = (page: unknown) =>
  Schema.decodeUnknownSync(
    Schema.Struct({
      records: Schema.NonEmptyArray(
        Schema.Struct({
          hits: Schema.NonEmptyArray(Schema.Struct({ contentOffset: Schema.Int })),
        }),
      ),
    }),
  )(page).records[0].hits[0];

test("a hit's contentOffset opens the payload where it matched", async () => {
  const { contentOffset } = firstHit(await read({ search: "late.key+" }));

  const page = await read({ refs: [calls.issue.action], contentOffset });

  expect(contentOffset).toBeGreaterThan(preamble.length);
  expect(page).toMatchObject({ records: [{ contentOffset, content: endOfPayload.slice(1) }] });
});

test("search finds a number too large for JavaScript to hold exactly", async () => {
  const page = await read({ search: "9007199254740993" });

  expect(refs(page)).toEqual([calls.issue.action]);
});

test("search finds a call's Action and Feedback by its server", async () => {
  const page = await read({ search: "GitHub" });

  expect(refs(page)).toEqual([calls.issue.action, calls.issue.feedback]);
  expect(page).toMatchObject({
    records: [{ hits: [{ field: "server" }] }, { hits: [{ field: "server" }] }],
  });
});

test("search finds every match in a long session", async () => {
  const requests = Array.from({ length: 30 }, (_, index) => `${preamble.repeat(4)}Refund ${index}`);
  const session = transcript(...requests).replace(sessionId, randomUUID());
  await workspace.importSession(session);

  expect(await read({ search: "refund", kinds: ["request"] })).toMatchObject({ matchCount: 30 });
});

test("search doesn't look in citations", async () => {
  expect(refs(await read({ search: calls.issue.action }))).toEqual([]);
});
