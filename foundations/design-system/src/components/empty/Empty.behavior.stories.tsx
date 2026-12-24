import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { middle, part, present, resolvedColor, systemColor, whenForced } from "../testing.ts";
import { Inline, NoResults, NothingYet, WithoutAScene } from "./Empty.stories.tsx";
import { Empty } from "./Empty.tsx";

const meta = {
  title: "Components/Feedback/Empty",
  tags: ["!dev", "!autodocs"],
  render: (args) => <Empty {...args} />,
} satisfies Meta<typeof Empty>;

export default meta;
type Story = StoryObj<typeof meta>;

const boxOf = (element: Element) => element.getBoundingClientRect();

const slot = (canvasElement: HTMLElement, name: string) =>
  present(canvasElement.querySelector(part("empty", name)));

async function expectWordsAlone(canvasElement: HTMLElement) {
  await expect(canvasElement.querySelector(".empty__drawing, .empty__icon")).toBeNull();
}

export const SceneIsDecorative: Story = {
  args: NothingYet.args,
  play: async ({ canvasElement }) => {
    await expect(slot(canvasElement, "drawing")).toHaveAttribute("aria-hidden", "true");
  },
};

export const ActionLinesUpWithTheTitle: Story = {
  args: NothingYet.args,
  play: async ({ canvas }) => {
    const title = canvas.getByText("No findings yet");
    const action = canvas.getByRole("button", { name: "New investigation" });

    await expect(boxOf(action).left).toBe(boxOf(title).left);
  },
};

export const SitsInTheMiddleOfTheView: Story = {
  args: NothingYet.args,
  play: async ({ canvasElement }) => {
    const root = boxOf(slot(canvasElement, "root"));
    const view = boxOf(canvasElement);
    const [before, after] = [root.left - view.left, view.right - root.right];

    await expect(Math.abs(before - after)).toBeLessThan(1);
  },
};

export const DescriptionIsQuieterThanTheTitle: Story = {
  args: NothingYet.args,
  play: async ({ canvas, canvasElement }) => {
    await expect(getComputedStyle(canvas.getByText(/first run finishes/u)).color).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("text.muted", canvasElement)),
    );
  },
};

export const WithoutASceneItIsWordsAlone: Story = {
  args: WithoutAScene.args,
  play: ({ canvasElement }) => expectWordsAlone(canvasElement),
};

export const NoResultsIsWordsAlone: Story = {
  args: NoResults.args,
  play: ({ canvasElement }) => expectWordsAlone(canvasElement),
};

export const InlineIsWordsAlone: Story = {
  args: Inline.args,
  play: ({ canvasElement }) => expectWordsAlone(canvasElement),
};

export const InlineActionEndsTheRow: Story = {
  args: Inline.args,
  play: async ({ canvas, canvasElement }) => {
    const root = boxOf(slot(canvasElement, "root"));
    const title = boxOf(canvas.getByText("No runs match your filters"));
    const action = boxOf(canvas.getByRole("button", { name: "Clear filters" }));

    await expect(action.left).toBeGreaterThan(title.right);
    await expect(root.right - action.right).toBe(title.left - root.left);
  },
};

export const InlineActionIsLevelWithTheWords: Story = {
  args: Inline.args,
  play: async ({ canvas, canvasElement }) => {
    const action = canvas.getByRole("button", { name: "Clear filters" });

    await expect(Math.abs(middle(action) - middle(slot(canvasElement, "words")))).toBeLessThan(1);
  },
};
