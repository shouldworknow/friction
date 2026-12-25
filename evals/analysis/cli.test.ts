import { fileURLToPath } from "node:url";
import { expect, test, vi } from "vite-plus/test";
import { harbor } from "@friction/harbor/analysis";
import { main, run } from "./cli.ts";
import sonnetReview from "./cases/sonnet.review.json" with { type: "json" };

const path = (file: string) => fileURLToPath(new URL(`./cases/${file}`, import.meta.url));
const original = [path("original.json"), path("original.review.json")];
const sonnet = [path("sonnet.json"), path("sonnet.review.json")];

test.each([
  ["names each saved Analysis", "| Measure | Reference | Original | Curated | Sonnet 4.6 |"],
  ["shows a discovery they all found", "| Project filter risk | found | found | found | found |"],
  ["shows a partial discovery", "| Detail retrieval | found | found | found | partial |"],
  ["shows a missed comparison", "| Reflection vs handoff | found | found | found | missed |"],
  ["shows a missed exception", "| Run 4 exception | found | found | found | missed |"],
  [
    "shows a count nobody stated",
    "| Issue detail calls | 142 | Not extracted | Not extracted | Not extracted |",
  ],
  [
    "separates a wrong count from omitted ones",
    "| Runs opening every unfinished issue | 4 | Not extracted | Not extracted | 5 (differs) |",
  ],
  [
    "compares extracted points with the reference",
    "| In-progress points | 8 | 8 (matches) | 8 (matches) | 13 (differs) |",
  ],
  [
    "compares extracted Runs with the reference",
    "| Reflections reporting manual arithmetic | 4 | 4 (matches) | 4 (matches) | 5 (differs) |",
  ],
])("the offline report %s", (_, row) => {
  expect(run([])).toContain(row);
});

test("a single review is reported without the saved ones", () => {
  expect(run(sonnet)).not.toContain("Curated");
});

test("a report shows the source of each judgment and count", () => {
  const { reported, commitments, communication, support } = sonnetReview;
  const report = run(sonnet);

  expect(report).toContain(`${reported.inProgressPoints.ref} “${reported.inProgressPoints.quote}”`);
  expect(report).toContain(commitments.source.quote);
  expect(report).toContain(communication.evidence.join(", "));
  expect(report).toContain(support.reason);
});

test("--prompt prints the packet that a saved review answers", () => {
  expect(run(["--prompt", path("sonnet.json")])).toContain(sonnetReview.id);
});

test.each([
  ["--prompt without an Analysis", ["--prompt"]],
  ["an unknown baseline", ["--against", "other", ...original]],
])("%s shows usage", (_, args) => {
  expect(() => run(args)).toThrow("Usage");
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

const originalAgainstCurated = run(["--against", "curated", ...original]);
const [comparisonSummary] = originalAgainstCurated.split("## Curated");

test("a named baseline is compared with the candidate alone", () => {
  expect(comparisonSummary).toContain("| Measure | Reference | Curated | Candidate |");
  expect(comparisonSummary).not.toContain("Sonnet");
});

test("the summary shows how many needed Records each assertion cites", () => {
  expect(comparisonSummary).toContain(
    "| Manual arithmetic | Reflections | F1.C1 · 5/5 | F1.C1 · 4/5 |",
  );
  expect(comparisonSummary).toContain(
    "| Both CSV fixes saved | Assignment calls | F2.C1 · 5/5 | F2.C1 · 0/5 |",
  );
});

test("the summary names the Records that the candidate dropped", () => {
  expect(comparisonSummary).toContain("Candidate F1.C1 dropped R4.REF");
  expect(comparisonSummary).toContain(
    "Candidate F2.C1 dropped R1.L74-75, R2.L74-75, R3.L72-73, R4.L74-75, R5.L64-65",
  );
});

const sonnetAgainstCurated = run(["--against", "curated", ...sonnet]);

test("what reviewers found important comes before their detailed notes", () => {
  const { reason, evidence } = sonnetReview.significance;
  const [overview] = sonnetAgainstCurated.split("## Curated");

  expect(overview).toContain("## What reviewers found important");
  expect(overview).toContain(
    `**Candidate** ${reason}\n\nReviewer evidence · ${evidence.join(", ")}`,
  );
});

test("a comparison states the Goal and where to look up Records", () => {
  expect(sonnetAgainstCurated).toContain(harbor.goal);
  expect(sonnetAgainstCurated).toContain("examples/harbor/records/baseline.json");
});

test("Analyses with no Claims in common aren't said to cite the same Records", () => {
  expect(sonnetAgainstCurated).toContain("0 of 8 Claims");
  expect(sonnetAgainstCurated).not.toContain("Matching Claims cite the same Records.");
});

test("an Analysis compared with itself cites the same Records on every Claim", () => {
  const report = run(["--against", "original", ...original]);
  expect(report).toContain("10 of 10 Claims");
  expect(report).toContain("Matching Claims cite the same Records.");
});
