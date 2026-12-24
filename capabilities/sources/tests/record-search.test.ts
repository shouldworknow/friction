import { expect, test } from "vite-plus/test";
import { searchRecord } from "../core/record-search.ts";

test("literal message hits use original UTF-16 offsets even after case-expanding characters", () => {
  const text = "İ🚦 [a.] then [A.]";
  const request = { kind: "request", turn: 1, line: 12, text } as const;
  expect(searchRecord("[a.]", request)).toEqual({
    hits: [
      { field: "content", excerpt: text, contentOffset: 4 },
      { field: "content", excerpt: text, contentOffset: 14 },
    ],
    moreHits: false,
  });
  expect(searchRecord("request", request)).toBeUndefined();
  expect(searchRecord("", request)).toBeUndefined();
});

const feedback = {
  kind: "feedback",
  actionPosition: 2,
  status: "failed",
  turn: 1,
  line: 14,
  payloadJson: '{"IssueId":9007199254740993,"other":[true,null,"issue"]}',
} as const;

test("payload keys and scalar values are searchable independently, preserving large integers", () => {
  expect(searchRecord("issue", feedback)?.hits).toEqual([
    { field: "content", excerpt: "IssueId", contentOffset: 2 },
    { field: "content", excerpt: "issue", contentOffset: feedback.payloadJson.indexOf("issue") },
  ]);
  expect(searchRecord("9007199254740993", feedback)?.hits).toEqual([
    { field: "content", excerpt: "9007199254740993", contentOffset: 11 },
  ]);
  expect(searchRecord("true,null", feedback)).toBeUndefined();
  expect(searchRecord("failed", feedback)).toBeUndefined();
});

test("escaped JSON is searched as text with offsets back into the retained JSON", () => {
  const payloadJson = '{"note":"\\u0041🚦\\n\\"hello\\" and hello"}';
  const record = { ...feedback, payloadJson };
  expect(searchRecord('"hello"', record)?.hits).toEqual([
    {
      field: "content",
      excerpt: 'A🚦\n"hello" and hello',
      contentOffset: payloadJson.indexOf('\\"'),
    },
  ]);
  expect(searchRecord("hello", record)?.hits.map((hit) => hit.contentOffset)).toEqual([
    payloadJson.indexOf("hello"),
    payloadJson.lastIndexOf("hello"),
  ]);
  expect(searchRecord("u0041", record)).toBeUndefined();
});

test("interaction matches identify the field and share the hit limit with content", () => {
  const interaction = { server: "issue-tracker", tool: "list_issues" };
  expect(searchRecord("ISSUE", feedback, interaction)).toEqual({
    hits: [
      { field: "server", excerpt: "issue-tracker" },
      { field: "tool", excerpt: "list_issues" },
      { field: "content", excerpt: "IssueId", contentOffset: 2 },
    ],
    moreHits: true,
  });
  const action = {
    kind: "action",
    turn: 1,
    line: 13,
    payloadJson: '["issue"]',
    ...interaction,
  } as const;
  expect(searchRecord("issue", action)?.moreHits).toBe(false);
  expect(searchRecord("list_", action)?.hits).toEqual([{ field: "tool", excerpt: "list_issues" }]);
});

test("a hit deep in a long message keeps a bounded excerpt around the match", () => {
  const text = "🍎".repeat(5000) + "Late warning" + "🍏".repeat(5000);
  const hit = searchRecord("warning", { kind: "agent", phase: "final", turn: 1, line: 42, text })
    ?.hits[0];
  expect(hit?.contentOffset).toBe(10005);
  expect(hit?.excerpt.length).toBeLessThanOrEqual(160);
  expect(hit?.excerpt).toContain("Late warning");
  expect(hit?.excerpt.isWellFormed()).toBe(true);
});

test("import truncation exposes the retained preview without matching the importer’s labels", () => {
  const payloadJson = JSON.stringify({ truncated: true, preview: '{"items":["Last item' });
  const record = { ...feedback, truncated: true, originalBytes: 5000000, payloadJson } as const;
  expect(searchRecord("preview", record)).toBeUndefined();
  expect(searchRecord("truncated", record)).toBeUndefined();
  expect(searchRecord("last", record)?.hits[0]?.contentOffset).toBe(payloadJson.indexOf("Last"));
});

test("truncated previews preserve literal JSON field matches and map offsets through both escape layers", () => {
  const preview = JSON.stringify({
    query: 'where "ok"',
    message: "early\nlate hit",
    tail: 'unfinished "quote"',
  }).slice(0, -2);
  const payloadJson = JSON.stringify({ truncated: true, preview });
  const record = { ...feedback, truncated: true, originalBytes: 5000000, payloadJson } as const;
  expect(searchRecord('query":', record)).toBeUndefined();
  expect(searchRecord('where "ok"', record)?.hits[0]?.contentOffset).toBe(
    payloadJson.indexOf("where"),
  );
  expect(searchRecord("late hit", record)?.hits[0]?.contentOffset).toBe(
    payloadJson.indexOf("late hit"),
  );
  expect(searchRecord('unfinished "quote"', record)?.hits[0]?.contentOffset).toBe(
    payloadJson.indexOf("unfinished"),
  );
});

test("an interruption has nothing to search", () => {
  const omission = { kind: "omission", turn: 1, line: 1, reason: "interrupted" } as const;
  expect(searchRecord("interrupted", omission)).toBeUndefined();
});

test("a truncated payload that isn't a preview is searched as it is", () => {
  const record = { ...feedback, truncated: true, originalBytes: 5000000 } as const;
  expect(searchRecord("IssueId", record)?.hits[0]?.contentOffset).toBe(2);
});
