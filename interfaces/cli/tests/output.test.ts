import { expect, test } from "vite-plus/test";
import {
  fields,
  fitTogether,
  indent,
  inline,
  lines,
  trustedLines,
  sections,
  splitScreens,
  text,
} from "../output.ts";

test("values can't move the cursor, reverse text or start a line", () => {
  const name = "a\u001b[2J\u202eb\nc\u2028d";
  const spelledOut = String.raw`a\u001b[2J\u202eb\u000ac\u2028d`;
  expect(text`Workspace ${name}`).toBe(`Workspace ${spelledOut}`);
  expect(fields({ Workspace: name })).toBe(`Workspace      ${spelledOut}`);
});

test("trusted text keeps its lines and spells out other control codes", () => {
  expect(trustedLines("First\n  second\u0007")).toBe("First\n  second\\u0007");
});

test("cleaned text stays the same when it's used again", () => {
  const cleaned = text`Source ${"\u001b"}`;
  expect(text`${cleaned}`).toBe(cleaned);
  expect(trustedLines(cleaned)).toBe(cleaned);
});

test("fields line up and leave out missing values", () => {
  expect(fields({ "Codex session": "one", Turns: 0, Workspace: undefined })).toBe(
    "Codex session  one\nTurns          0",
  );
});

test("joining leaves out missing parts", () => {
  const parts = [text`a`, undefined, false as const, text`b`];
  expect(inline(parts)).toBe("a · b");
  expect(lines(parts)).toBe("a\nb");
  expect(sections(parts)).toBe("a\n\nb");
});

test("indenting moves every line", () => {
  expect(indent(lines([text`a`, text`b`]))).toBe("  a\n  b");
});

test("splitting long text keeps all of it, with each character whole", () => {
  const long = text`${`a${"😀".repeat(5000)}`}`;
  const screens = splitScreens(long);
  expect(screens.join("")).toBe(long);
  expect(screens.length).toBeGreaterThan(1);
  for (const screen of screens) expect(screen.isWellFormed()).toBe(true);
});

test("splitting many lines keeps each screen short", () => {
  const long = lines(Array.from({ length: 100 }, (_, line) => text`${line}`));
  const screens = splitScreens(long);
  expect(screens.join("")).toBe(long);
  expect(screens).toHaveLength(3);
});

const block = (count: number) => lines(Array.from({ length: count }, () => text`a`));

test("two blocks share a screen of 40 lines or 4,096 characters", () => {
  expect(fitTogether(block(20), block(20))).toBe(true);
  expect(fitTogether(block(20), block(21))).toBe(false);
  expect(fitTogether(text`${"a".repeat(4000)}`, text`${"a".repeat(94)}`)).toBe(true);
  expect(fitTogether(text`${"a".repeat(4000)}`, text`${"a".repeat(95)}`)).toBe(false);
});
