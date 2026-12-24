import { prepareScanner } from "@friction/ingestion/testing";
import { beforeAll, expect, test } from "vite-plus/test";
import { openImports, withToolCalls } from "../testing/import-reviews.ts";
import { transcript } from "../testing/imports.ts";

let server: Awaited<ReturnType<typeof openImports>>;

beforeAll(async () => {
  await prepareScanner();
  server = await openImports();

  return () => server[Symbol.asyncDispose]();
}, 90_000);

const refs = (sourceId: string, positions: readonly number[]) =>
  positions.map((position) => `${sourceId}.R${position}`);

test.for([
  { name: "password", value: "123456", request: '🪁 Earlier {"code":123456}' },
  { name: "authentication", value: "ref_mock_337", request: "Earlier ref_mock_337" },
])("a later $name cites the saved Record that already contains it", async (example) => {
  const { name, value, request } = example;
  const project = await server.createProject();
  const { sourceId } = await project.save(request);

  const summary = await project.preview(transcript(request, name + "=" + value));

  expect(summary).toMatchObject({
    outcome: "conflict",
    previewId: null,
    added: 0,
    disclosureRefs: refs(sourceId, [1]),
  });
  expect(JSON.stringify(summary)).not.toContain(value);
  expect(await project.cli("sources", "show", sourceId)).toContain(value);
});

const echo = "Earlier synthetic_figure_7129";
const publicText = "Public project ID";
const encoded = String.raw`Callback {"id":"synthetic\u005ffigure_7129"}`;
const credential = "token=synthetic_figure_7129";

test.for([
  {
    change: "every turn has moved",
    turns: ["New first turn", echo, publicText, encoded, credential],
  },
  { change: "the saved turns are gone", turns: [credential] },
  { change: "only one saved turn is left", turns: [publicText, credential] },
  { change: "the credential has another name", turns: ["authentication=synthetic_figure_7129"] },
])("every saved copy of a credential is cited when $change", async ({ turns }) => {
  const project = await server.createProject();
  const { sourceId } = await project.save(echo, publicText, encoded);

  const summary = await project.preview(transcript(...turns));

  expect(summary).toMatchObject({
    outcome: "conflict",
    disclosureRefs: refs(sourceId, [1, 5]),
  });
  expect(JSON.stringify(summary)).not.toContain("synthetic_figure_7129");
});

test.for([
  { place: "another turn", turns: ["Changes only", "token=unrelated_mock"] },
  { place: "the same position", turns: ["Earlier token=unrelated_mock"] },
])("an unrelated credential in $place doesn't cite a saved Record", async ({ turns }) => {
  const project = await server.createProject();
  await project.save(echo, publicText, encoded);

  expect(await project.preview(transcript(...turns))).toMatchObject({
    outcome: "conflict",
    disclosureRefs: [],
  });
});

const call = {
  server: "rail",
  tool: "find",
  arguments: { route: "express" },
  result: { content: ["Earlier alpha", "beta heard"].map((text) => ({ type: "text", text })) },
};
const failedCall = { ...call, error: { message: "Incomplete" } };

test.for([
  { place: "Feedback, across two blocks", value: "alpha\nbeta", positions: [3, 5] },
  { place: "a server's name", value: "rail", positions: [2, 4] },
  { place: "a tool's name", value: "find", positions: [2, 4] },
  { place: "an Action's arguments", value: "express", positions: [2, 4] },
  { place: "an agent's reply", value: "Done", positions: [6] },
])("a credential saved in $place is cited", async ({ value, positions }) => {
  const project = await server.createProject();
  const saved = withToolCalls(transcript("Check token=synthetic_hidden"), call, failedCall);
  const { sourceId } = await (await project.review(saved)).confirm();

  const summary = await project.preview(
    transcript("Updated token=[REDACTED]", JSON.stringify({ token: value })),
  );

  expect(summary).toMatchObject({
    outcome: "conflict",
    disclosureRefs: refs(sourceId, positions),
  });
});
