import { expect, test } from "vite-plus/test";

import { preview, previews, withoutTestCode } from "./previews.ts";

const badge = {
  name: "Badge",
  group: "Data",
  members: ["Badge"],
  file: "src/components/badge/Badge.stories.tsx",
  stories: new Map([
    ["Neutral", "Neutral"],
    ["Hypothesis", "Hypothesis"],
    ["Outcomes", "Outcomes"],
    ["ImprovementOrRegression", "Improvement or regression"],
  ]),
};

test("shows a story without its tests", () => {
  const story = `export const Open: Story = {
  tags: ["!dev"],
  args: { label: "Open" },
  play: async () => {},
} satisfies Story;`;
  const shown = withoutTestCode(story);
  expect(shown).toContain('args: { label: "Open" }');
  expect(shown).not.toMatch(/tags|play/u);
});

test("draws with the design system's own bundle", async () => {
  const html = (await preview(badge, ["Badge", "Stack", "Inline"])).html(181);
  expect(html).toMatch(/^<!-- @dsCard group="Data" height=181 -->/u);
  expect(html).toContain("components.Badge");
  expect(html).not.toContain("storybook/react");
});

test("a card named after no component says it's a page", async () => {
  const badges = await preview({ ...badge, name: "Badges" }, ["Badge", "Stack", "Inline"]);
  expect(badges.html(181)).toMatch(/^<!-- @dsCard group="Data" height=181 page -->/u);
});

test("a preview can't use what the design system keeps to itself", async () => {
  await expect(preview(badge, [])).rejects.toThrow(/isn't public/u);
});

test("a preview can't leave out a story that's gone", async () => {
  const table = { ...badge, name: "Table" };
  await expect(preview(table, ["Badge"])).rejects.toThrow(/no documented story RowLinks/u);
});

test("choices for a component that's gone need updating", async () => {
  await expect(previews({ cards: [badge], exports: [] })).rejects.toThrow(/Nothing is named/u);
});
