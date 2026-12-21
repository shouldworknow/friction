import { fileURLToPath } from "node:url";
import { expect, test, vi } from "vite-plus/test";
import { main, run } from "./cli.ts";
import sonnetReview from "./cases/sonnet.review.json" with { type: "json" };

test("the offline report separates omitted counts, wrong counts and partial discoveries", () => {
  const report = run([]);
  expect(report).toContain("| Measure | Reference | Original | Curated | Sonnet 4.6 |");
  expect(report).toContain("| Project filter risk | found | found | found | found |");
  expect(report).toContain("| Detail retrieval | found | found | found | partial |");
  expect(report).toContain("| Reflection vs handoff | found | found | found | missed |");
  expect(report).toContain("| Run 4 exception | found | found | found | missed |");
  expect(report).toContain("| Issue detail calls | 142 | Not stated | Not stated | Not stated |");
  expect(report).toContain(
    "| Runs opening every unfinished issue | 4 | Not stated | Not stated | 5 (differs) |",
  );
  expect(report).toContain("| In-progress points | 8 | 8 (matches) | 8 (matches) | 13 (differs) |");
  expect(report).toContain(
    "| Reflections reporting manual arithmetic | 4 | 4 (matches) | 4 (matches) | 5 (differs) |",
  );
});

const path = (file: string) => fileURLToPath(new URL("./cases/" + file, import.meta.url));

test("a single review shows the source of each judgment and count", () => {
  const candidate = path("sonnet.json");
  expect(run(["--prompt", candidate])).toContain(sonnetReview.id);
  const report = run([candidate, path("sonnet.review.json")]);
  expect(report).not.toContain("Curated");
  expect(report).toContain(sonnetReview.reported.inProgressPoints.ref);
  expect(report).toContain(sonnetReview.reported.inProgressPoints.quote);
  expect(report).toContain(sonnetReview.commitments.source.quote);
  expect(report).toContain(sonnetReview.communication.evidence.join(", "));
  expect(report).toContain(sonnetReview.support.reason);
  expect(() => run(["--prompt"])).toThrow("Usage");
});

test("the packet sent to stdout omits the candidate filename", () => {
  using log = vi.spyOn(console, "log").mockImplementation(() => {});
  expect(main(["--prompt", path("sonnet.json")])).toBe(0);
  expect(log).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/^Evaluation id: /));
  expect(log.mock.calls[0]?.[0]).not.toMatch(/sonnet/i);
});

test("a stale review fails the command without printing a report", () => {
  using error = vi.spyOn(console, "error").mockImplementation(() => {});
  using log = vi.spyOn(console, "log").mockImplementation(() => {});
  expect(main([path("original.json"), path("curated.review.json")])).toBe(1);
  expect(error).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("different input"));
  expect(log).not.toHaveBeenCalled();
});

test("a named baseline exposes the two gaps before the narrative reviews", () => {
  const report = run(["--against", "curated", path("original.json"), path("original.review.json")]);
  const summary = report.split("## Curated")[0]!;
  expect(summary).toContain("| Measure | Reference | Curated | Candidate |");
  expect(summary).toContain("| Manual arithmetic | Reflections | F1.C1 · 5/5 | F1.C1 · 4/5 |");
  expect(summary).toContain(
    "| Both CSV fixes saved | Assignment calls | F2.C1 · 5/5 | F2.C1 · 0/5 |",
  );
  expect(summary).toContain("Candidate F1.C1 dropped R4.REF");
  expect(summary).toContain(
    "Candidate F2.C1 dropped R1.L74-75, R2.L74-75, R3.L72-73, R4.L74-75, R5.L64-65",
  );
  expect(summary).not.toContain("Sonnet");
  expect(() =>
    run(["--against", "other", path("original.json"), path("original.review.json")]),
  ).toThrow("Usage");
});
