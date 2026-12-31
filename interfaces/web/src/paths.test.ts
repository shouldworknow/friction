import { expect, test } from "vite-plus/test";
import { openingFrom } from "./investigations/evidence.ts";
import { paths, withEvidence, withRecord } from "./paths.ts";
import { readingFrom } from "./sources/reading.ts";

const opened = (path: string) => {
  const { pathname, searchParams } = new URL(path, "http://127.0.0.1");
  return { pathname, search: Object.fromEntries(searchParams) };
};

test.for([
  ["page", paths.investigation("Acme", "inv_1"), {}],
  ["tab", paths.tab("Acme", "inv_1", "regressions"), { tab: "regressions" }],
] as const)("a link to evidence opens it on the same %s", ([, page, kept]) => {
  const { pathname, search } = opened(withEvidence(page, { source: 2, record: 6 }));

  expect(pathname).toBe("/workspaces/Acme/investigations/inv_1");
  expect(search).toMatchObject(kept);
  expect(openingFrom(search)).toEqual({ source: 2, record: 6 });
});

test.for([
  [false, { record: 5 }],
  [true, { record: 5, failed: true }],
] as const)("a link to a Record keeps showing only failed calls: %s", ([failed, reading]) => {
  const { search } = opened(withRecord(paths.source("Acme", "src_1"), 5, failed));

  expect(readingFrom(search)).toEqual(reading);
});

test("a Workspace's name stays one part of the address, whatever it holds", () => {
  const { pathname, search } = opened(paths.sources("R&D / Q3?"));

  expect(pathname.split("/").map(decodeURIComponent)).toEqual([
    "",
    "workspaces",
    "R&D / Q3?",
    "sources",
  ]);
  expect(search).toEqual({});
});

const finding = { investigation: "inv_1", number: 2 };

test.for([
  ["a question", paths.newInvestigation("Acme"), paths.newInvestigation("Acme", "inv_0")],
  ["a check", paths.check("Acme", finding), paths.check("Acme", finding, "inv_0")],
])("%s starts from an earlier Investigation only if there is one", ([, first, again]) => {
  expect(opened(String(first)).search).toEqual({});
  expect(opened(String(again))).toEqual({
    pathname: opened(String(first)).pathname,
    search: { from: "inv_0" },
  });
});
