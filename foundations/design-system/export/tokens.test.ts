import { expect, test } from "vite-plus/test";

import { everyToken, exportedName, fontFiles, stylesheet, tokens } from "./tokens.ts";

const all = tokens();
const named = new Map(everyToken(all).map((token) => [token.name, token]));

test("names a token as a stylesheet can", () => {
  expect(exportedName("sizes.commandPaletteResults")).toBe("sizes-command-palette-results");
});

test("says what every token is for", () => {
  const styles = all.type.groups.flatMap((group) => group.styles);
  const silent = [...everyToken(all), ...styles].filter(({ usage }) => /^( |$)/u.test(usage));
  expect(silent.map(({ name }) => name)).toEqual([]);
});

test("names each token once", () => {
  expect(named.size).toBe(everyToken(all).length);
});

test("gives a semantic color the primitive it stands for in each theme", () => {
  expect(named.get("text-default")).toMatchObject({
    value: { light: "{gray-light-12}", dark: "{gray-dark-12}" },
  });
});

test("says what a color holds against others, as its test requires", () => {
  expect(named.get("border-control")?.usage).toMatch(
    / Holds 3:1 on error-surface, warning-surface, .+ and every surface\.$/u,
  );
  expect(named.get("accent-edge")?.usage).toContain("every surface that isn't hovered");
  expect(named.get("border-strong")?.usage).toContain("no contrast guarantee");
});

test("gives a wash its own color, since the format can't mix one", () => {
  const css = stylesheet(all);
  expect(css.match(/--surface-hover:oklch\([\d. ]+ \/ 0\.06\);/gu)).toHaveLength(2);
});

test("leaves out what only a stylesheet can work out", () => {
  expect(named.has("sizes-control")).toBe(true);
  for (const computed of ["sizes-line", "sizes-viewport", "spacing-switch-inset"]) {
    expect(named.has(computed)).toBe(false);
  }
});

test("resolves what each text style is set in", () => {
  const heading = all.type.groups.flatMap(({ styles }) => styles);
  expect(heading.find(({ name }) => name === "heading-25")).toMatchObject({
    fontSize: "1.5625rem",
    lineHeight: 1.25,
    fontWeight: 500,
    letterSpacing: "-0.01em",
  });
  expect(all.type.groups.map(({ name, family }) => [name, family])).toContainEqual([
    "Record",
    "mono",
  ]);
});

test("carries every font file it names", () => {
  const files = fontFiles();
  expect(all.type.fonts.length).toBeGreaterThan(0);
  expect(all.type.fonts.filter(({ file }) => !files.has(`project/${file}`))).toEqual([]);
});

test("writes tokens as variables that refer to each other", () => {
  const css = stylesheet(all);
  expect(css).toContain("--text-default:var(--gray-light-12);");
  expect(css).toContain('[data-theme="dark"]{');
});
