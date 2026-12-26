import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { computedStyle, focusedControlStyle, resolvedLength, settled } from "../testing.ts";
import examples, { LongTrail, Narrow, WithoutATrail } from "./Breadcrumbs.stories.tsx";
import { Breadcrumbs } from "./Breadcrumbs.tsx";

const meta = {
  title: "Components/Navigation/Breadcrumbs",
  tags: ["!dev", "!autodocs"],
  render: (args) => <Breadcrumbs {...args} />,
  args: examples.args,
} satisfies Meta<typeof Breadcrumbs>;

export default meta;
type Story = StoryObj<typeof meta>;

type Canvas = Parameters<NonNullable<Story["play"]>>[0]["canvas"];

const trail = (canvas: Canvas) => canvas.getByRole("navigation", { name: "Breadcrumb" });
const currentPage = (canvas: Canvas) =>
  canvas.getByRole("heading", { level: 1, name: examples.args.current });

const isShortened = (element: Element) => element.scrollWidth > element.clientWidth;

async function expectOnlyLongStepShortened(canvas: Canvas) {
  const steps = canvas.getAllByRole("link");
  await expect(steps.map(isShortened)).toEqual([false, true]);
}

export const EachStepAboveIsALink: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "#investigation",
      "#findings",
    ]);
    await expect(canvas.getAllByRole("listitem")).toHaveLength(3);
  },
};

export const CurrentPageIsMarked: Story = {
  play: async ({ canvas }) => {
    await expect(trail(canvas)).toBeVisible();
    await expect(currentPage(canvas)).toHaveAttribute("aria-current", "page");
  },
};

export const WithoutATrailThePagesNameStandsAlone: Story = {
  args: WithoutATrail.args,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { level: 1, name: "Findings" })).toBeVisible();
    await expect(canvas.queryByRole("navigation")).toBeNull();
  },
};

export const LongNameShortensWithoutATrail: Story = {
  args: { trail: [] },
  decorators: Narrow.decorators,
  play: async ({ canvas, canvasElement }) => {
    await expect(isShortened(currentPage(canvas))).toBe(true);
    await expect(isShortened(canvasElement)).toBe(false);
  },
};

export const FocusedStepStandsOut: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    const focused = focusedControlStyle(canvasElement);
    const firstStep = canvas.getByRole("link", { name: "Plan the next cycle" });

    await userEvent.tab();
    await settled();

    await expect(firstStep).toHaveFocus();
    await expect(computedStyle(firstStep, ...Object.keys(focused))).toEqual(focused);
  },
};

export const LongStepsShortenBeforeTheCurrentPage: Story = {
  args: LongTrail.args,
  decorators: LongTrail.decorators,
  play: async ({ canvas }) => {
    await expectOnlyLongStepShortened(canvas);
    await expect(isShortened(currentPage(canvas))).toBe(false);
  },
};

export const CurrentPageShortensOnceLongStepsHave: Story = {
  args: LongTrail.args,
  decorators: Narrow.decorators,
  play: async ({ canvas }) => {
    await expectOnlyLongStepShortened(canvas);
    await expect(isShortened(currentPage(canvas))).toBe(true);
    await expect(isShortened(trail(canvas))).toBe(false);
  },
};

export const ShortStepsShortenOnceTheCurrentPageIsAtItsLeast: Story = {
  args: {
    trail: [
      { label: "Sources", href: "#sources" },
      { label: "Import a session", href: "#import" },
    ],
  },
  decorators: [
    (Story) => (
      <div style={{ width: 240 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getAllByRole("link").some(isShortened)).toBe(true);
    await expect(`${currentPage(canvas).clientWidth}px`).toBe(
      resolvedLength("sizes.shortened", canvasElement),
    );
    await expect(isShortened(trail(canvas))).toBe(false);
  },
};
