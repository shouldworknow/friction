import { expect, test } from "vite-plus/test";
import { run, workspace } from "./replying-server.ts";

const ref = "src_019ae9bb-c725-73fc-9d79-eab51264b182.R1";

const show = async (record: object) => {
  const found = { workspace, total: 1, matchCount: 1, nextOffset: null, records: [record] };
  const { output } = await run(["records", "--search", "start"], [found]);
  return output();
};

const request = { ref, kind: "request", turn: 1, content: "Start the cycle" };

test("a Record cut short at import says so, unlike one that is only shortened here", async () => {
  expect(await show({ ...request, truncated: true, originalBytes: 9000 })).toContain(
    `${ref} · Turn 1 · TRUNCATED\n`,
  );
  expect(await show({ ...request, shortened: true })).not.toContain("TRUNCATED");
});

test("a Record with more matches than are shown says so", async () => {
  const hits = [{ field: "content", excerpt: "start again" }];

  expect(await show({ ...request, hits, moreHits: true })).toMatch(
    /Match {2}start again\n {2}More matches in this Record/,
  );
  expect(await show({ ...request, hits, moreHits: false })).not.toContain("More matches");
});

test("an interrupted call is shown without the outcome it never had", async () => {
  const action = { ...request, kind: "action", server: "harbor", tool: "find", content: "{}" };

  expect(await show(action)).toMatch(/^ {2}Action {2}harbor \/ find$/m);
});
