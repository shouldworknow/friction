import { expect, test } from "vite-plus/test";
import { run, workspace } from "./replying-server.ts";

const uuid = "019ae9bb-c725-43fc-9d79-eab51264b18";
const id = `inv_${uuid}0`;
const before = `src_${uuid}1`;
const after = `src_${uuid}2`;
const about = {
  id,
  question: null,
  analyst: "claude",
  progress: "finished",
  startedAt: "2026-12-27T10:00:00.000Z",
  records: 9,
};
const change = "The error names\nthe next free day.";

const difference = {
  effect: "improvement",
  title: "Fewer agents guess",
  summary: "None guessed, down from one.",
  situation: "When dates overlapped",
  sources: [
    { source: before, shown: true, note: "Guessed twice", evidence: [`${before}.R3`] },
    { source: after, shown: false, note: "Used the free day", evidence: [`${after}.R3`] },
  ],
  whatHappened: [{ statement: "One used the free day.", evidence: [`${after}.R3`] }],
  wasItTheChange: { explanation: "Probably.", evidence: [`${after}.R3`] },
};

async function show(finding: object | null, progress = "finished") {
  const comparison = {
    change,
    finding: null,
    baselineRemoved: 2,
    result: finding && { finding, others: [] },
  };
  const sources = [
    { id: before, records: 4, afterChange: false },
    { id: after, records: 5, afterChange: true },
  ];
  const investigation = {
    ...about,
    progress,
    sources,
    findings: [],
    comparison,
    checkingSince: null,
  };
  const { output } = await run(
    ["investigations", "show", id],
    [{ workspace, investigation, removed: [before] }],
  );
  return output();
}

test("list shows what a comparison checks and how it went", async () => {
  const listed = {
    workspace,
    investigations: [
      {
        ...about,
        sources: 2,
        findings: 0,
        comparison: { change, improvements: 1, regressions: 2, unchanged: false, unclear: false },
      },
    ],
  };

  const { output } = await run(["investigations", "list"], [listed]);

  expect(output()).toContain(
    [
      `Investigation ${id} · 1 Improvement · 2 Regressions`,
      "  Change: The error names the next free day.",
    ].join("\n"),
  );
});

test("show says how often it happened before and after, and in which Sources", async () => {
  const shown = await show(difference);

  expect(shown).toContain(`Investigation ${id} · 1 Improvement\n`);
  expect(shown).toContain(
    [
      "1. Fewer agents guess",
      "   Improvement · 1 of 1 before · 0 of 1 after",
      "   One used the free day.",
      `     ${after}.R3`,
      "",
      "   When dates overlapped",
      "   Before: Guessed twice",
      `     ${before}.R3 (Source removed)`,
      "   After: Used the free day",
      `     ${after}.R3`,
      "",
      "   Was it the change? (interpretation)",
      "   Probably.",
      `     ${after}.R3`,
    ].join("\n"),
  );
});

test("show says how much of the Baseline is gone", async () => {
  expect(await show(difference)).toContain(
    "2 Sources of the Baseline had been removed before this Comparison.",
  );
});

test("show says why a change made no difference", async () => {
  const shown = await show({
    ...difference,
    effect: "unchanged",
    sources: difference.sources.map((source) => ({ ...source, shown: true })),
  });

  expect(shown).toContain(`Investigation ${id} · no change\n`);
  expect(shown).toContain("   No change · 1 of 1 before · 1 of 1 after\n");
  expect(shown).toContain("   Why nothing changed (interpretation)\n   Probably.");
});

test("show says what would settle a comparison that can't tell", async () => {
  const shown = await show({
    ...difference,
    effect: "unclear",
    sources: difference.sources.slice(0, 1),
    whatWouldSettleIt: "Plan a cycle right after another one.",
  });

  expect(shown).toContain(`Investigation ${id} · can't tell\n`);
  expect(shown).toContain("   Can't tell · 1 of 1 before · never came up after\n");
  expect(shown).toContain(
    "   What would settle it (suggestion)\n   Plan a cycle right after another one.",
  );
});

test.for([
  { progress: "timedOut", says: "The analyst ran out of time. Compare with fewer later Sources." },
  { progress: "cancelled", says: "The analyst was stopped before it finished." },
  { progress: "interrupted", says: "Friction didn't save how this Comparison ended." },
])("show gives advice that fits a comparison when it is $progress", async ({ progress, says }) => {
  const shown = await show(null, progress);

  expect(shown).toContain("  Change: The error names the next free day.\n");
  expect(shown).toContain(says);
  expect(shown).not.toMatch(/question|Findings/);
});
