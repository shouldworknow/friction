import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import {
  computedStyle,
  focusedControlStyle,
  part,
  present,
  resolvedLength,
  settled,
} from "../testing.ts";
import examples from "./Disclosure.stories.tsx";
import { Disclosure } from "./Disclosure.tsx";

const meta = {
  title: "Components/Data/Disclosure",
  tags: ["!dev", "!autodocs"],
  args: examples.args,
  render: (args) => <Disclosure {...args} />,
} satisfies Meta<typeof Disclosure>;

export default meta;
type Story = StoryObj<typeof meta>;
type Canvas = Parameters<NonNullable<Story["play"]>>[0]["canvas"];

const trigger = (canvas: Canvas) => canvas.getByRole("button", { name: "Run configuration" });

const summary = (canvas: Canvas) => canvas.getByText("Run configuration");

const detail = (canvas: Canvas) =>
  canvas.getByText(/Claude, with the browser tool/, { selector: "p" });

const panel = (canvasElement: HTMLElement) =>
  present(canvasElement.querySelector<HTMLElement>(part("disclosure", "panel")));

async function expectShown(canvas: Canvas) {
  await settled();
  await expect(trigger(canvas)).toHaveAttribute("aria-expanded", "true");
  await expect(detail(canvas)).toBeVisible();
}

async function expectHidden(canvas: Canvas) {
  await settled();
  await expect(trigger(canvas)).toHaveAttribute("aria-expanded", "false");
  await expect(detail(canvas)).not.toBeVisible();
}

export const HiddenAtFirst: Story = {
  play: async ({ canvas }) => {
    await expectHidden(canvas);
  },
};

export const OpenFromTheStart: Story = {
  args: { defaultOpen: true },
  play: async ({ canvas }) => {
    await expectShown(canvas);
  },
};

export const ClickShowsTheDetail: Story = {
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(trigger(canvas));

    await expectShown(canvas);
    await expect(args.onOpenChange).toHaveBeenLastCalledWith(true);
  },
};

export const EnterShowsTheDetail: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab();
    await userEvent.keyboard("{Enter}");

    await expectShown(canvas);
  },
};

export const SpaceHidesTheDetail: Story = {
  args: { defaultOpen: true },
  play: async ({ canvas, userEvent }) => {
    await expectShown(canvas);

    await userEvent.tab();
    await userEvent.keyboard(" ");

    await expectHidden(canvas);
  },
};

const chevronDegrees = (canvas: Canvas) => {
  const chevron = present(trigger(canvas).querySelector("span:last-child"));
  const { a, b } = new DOMMatrix(getComputedStyle(chevron).transform);
  return Math.round((Math.atan2(b, a) * 180) / Math.PI);
};

export const ChevronTurnsDownToTheDetail: Story = {
  play: async ({ canvas, userEvent }) => {
    const [across, down] = [-90, 0];
    await expect(chevronDegrees(canvas)).toBe(across);

    await userEvent.click(trigger(canvas));
    await settled();

    await expect(chevronDegrees(canvas)).toBe(down);
  },
};

export const GrowsToTheDetailsHeight: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(trigger(canvas));
    await settled();

    const { offsetHeight, scrollHeight } = panel(canvasElement);
    await expect(offsetHeight).toBe(scrollHeight);
    await expect(panel(canvasElement)).toHaveStyle({ transitionProperty: "height, opacity" });
  },
};

export const LeavesRoomBeneathTheDetail: Story = {
  args: { defaultOpen: true },
  play: async ({ canvas, canvasElement }) => {
    await settled();

    const room =
      panel(canvasElement).getBoundingClientRect().bottom -
      detail(canvas).getBoundingClientRect().bottom;
    await expect(`${room}px`).toBe(resolvedLength("spacing.2", canvasElement));
  },
};

export const DetailLinesUpWithItsSummary: Story = {
  args: { defaultOpen: true },
  play: async ({ canvas }) => {
    await expect(detail(canvas).getBoundingClientRect().left).toBe(
      summary(canvas).getBoundingClientRect().left,
    );
  },
};

export const FocusShowsOnItsSummary: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.tab();
    await settled();

    const focused = focusedControlStyle(canvasElement);
    await expect(computedStyle(summary(canvas), ...Object.keys(focused))).toEqual(focused);
  },
};
