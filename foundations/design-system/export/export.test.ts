import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { afterAll, beforeAll, expect, test } from "vite-plus/test";

import * as Friction from "../src/index.ts";
import { designSystem } from "./export.ts";
import { type Files, write } from "./files.ts";
import { onThePage } from "./previews.ts";
import { heights } from "./render.ts";

let files: Files;
let directory: string;

beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), "design-system-"));
  files = await designSystem();
}, 120_000);

afterAll(async () => {
  await rm(directory, { recursive: true, force: true });
});

const text = (path: string) => String(files.get(path));
const paths = (pattern: RegExp) => [...files.keys()].filter((path) => pattern.test(path));

test("every public component has a guide", () => {
  const guides = paths(/^project\/components\/\w+\/README\.md$/u).map(text);
  // The bundler numbers those whose names a global also has, such as Record.
  const described = (name: string) =>
    guides.some((guide) => new RegExp(`declare (?:function|const) ${name}\\b`, "u").test(guide));
  const components = Object.keys(Friction).filter((name) => /^[A-Z]/u.test(name));
  expect(components.filter((name) => !described(name))).toEqual([]);
});

// A description that isn't directly above its component describes nothing.
test("every guide says when to use its component", () => {
  const silent = paths(/^project\/components\/\w+\/README\.md$/u).filter(
    (path) => !text(path).includes("\n## When to use\n"),
  );
  expect(silent).toEqual([]);
});

// Shows a guide's example on a page that has the components.
const showing = `
  import { examples } from "/export/examples.tsx";
  window.show = (name) => ReactDOM.createRoot(document.querySelector("#root"))
    .render(<Friction.Announcer>{examples[name]}</Friction.Announcer>);
`;

test("every guide's example renders", async () => {
  const names = paths(/^project\/components\/\w+\/README\.md$/u).map((path) => path.split("/")[2]);
  const code = await onThePage("An example", showing, Object.keys(Friction));
  const page = (name = "") =>
    `<!doctype html><head></head><div id="root"></div><script>${code};show("${name}");</script>`;
  const shown = await heights(
    new Map(names.map((name = "") => [name, { html: () => page(name), height: 600 }])),
    files,
    "",
  );
  expect(shown.size).toBe(names.length);
}, 60_000);

test.for(["Menu", "FilterBar"])(
  "the %s example opens one menu",
  { timeout: 60_000 },
  async (name) => {
    const code = await onThePage("An example", showing, Object.keys(Friction));
    await using browser = await chromium.launch();
    const page = await browser.newPage();
    await page.setContent('<div id="root"></div>');
    for (const script of ["lib/react.production.js", "lib/react-dom.production.js", "bundle.js"])
      await page.addScriptTag({ content: text(`project/components/${script}`) });
    await page.addScriptTag({ content: `${code};show("${name}")` });

    await page.locator("[aria-haspopup=menu]").click();
    await page.getByRole("menuitem").first().waitFor();

    expect(await page.getByRole("menu").count()).toBe(1);
  },
);

test("every guide has a preview as tall as what it shows", () => {
  for (const path of paths(/^project\/components\/\w+\/README\.md$/u)) {
    const html = text(path.replace("README.md", "preview.html"));
    expect(Number(/ height=(\d+)/u.exec(html)?.[1])).toBeGreaterThan(48);
  }
});

test("lists components by what they're for, as Storybook does", () => {
  const header = text("project/components/bundle.js").split("\n")[0];
  expect(header).toMatch(/"Button".*"Checkbox".*"Notice".*"Tabs".*"Dialog".*"Table".*"Text"/u);
});

test("holds nothing about the machine that made it", () => {
  const mentions = [...files.keys()].filter((path) => text(path).includes(process.cwd()));
  expect(mentions).toEqual([]);
});

test("records what each upload held, to find the ones that change", () => {
  const uploads = paths(/^assets\//u).map((path) => path.replace("assets/", ""));
  expect(uploads).toContain("Logos/friction-icon.svg");
  expect(JSON.parse(text("project/tokens.json"))).toMatchObject({
    meta: { assets: Object.fromEntries(uploads.map((path) => [path, expect.any(String)])) },
  });
});

test("a preview that fails to render stops the export", async () => {
  const broken = new Map([["Broken", { html: () => "<head></head><script>missing()</script>" }]]);
  await expect(heights(broken, files, "")).rejects.toThrow(/Broken's preview failed/u);
});

test("a preview of what opens over the page needs a height", async () => {
  const module = "<head></head><div id=root></div><div><p>Opened</p></div>";
  await expect(heights(new Map([["Drawer", { html: () => module }]]), files, "")).rejects.toThrow(
    /Drawer opens over the page/u,
  );
});

test("replaces what an earlier export left", async () => {
  const output = join(directory, "output");
  await write(output, new Map([["project/old.md", "old"]]));
  await write(output, new Map([["project/new.md", "new"]]));
  await expect(readFile(join(output, "project/old.md"))).rejects.toThrow(/ENOENT/u);
  await expect(readFile(join(output, "project/new.md"), "utf8")).resolves.toBe("new");
  await expect(readFile(join(output, "project/assets/Icons/README.md"), "utf8")).resolves.toMatch(
    /^# Icons/u,
  );
});
