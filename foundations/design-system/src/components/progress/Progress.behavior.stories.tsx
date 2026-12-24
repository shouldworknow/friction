import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import {
  computedStyle,
  part,
  present,
  resolvedColor,
  systemColor,
  whenForced,
} from "../testing.ts";
import { Counted, NotKnownYet } from "./Progress.stories.tsx";
import { Progress } from "./Progress.tsx";

const meta = {
  title: "Components/Feedback/Progress",
  tags: ["!dev", "!autodocs"],
  render: (args) => <Progress {...args} />,
} satisfies Meta<typeof Progress>;

export default meta;
type Story = StoryObj<typeof meta>;

const fill = (canvasElement: HTMLElement) =>
  present(canvasElement.querySelector(part("progress", "indicator")));

const track = (canvasElement: HTMLElement) =>
  present(canvasElement.querySelector(part("progress", "track")));

export const SaysHowMuchIsDone: Story = {
  args: Counted.args,
  play: async ({ canvas }) => {
    const bar = canvas.getByRole("progressbar", { name: "Runs" });

    await expect(bar).toHaveAttribute("aria-valuenow", "3");
    await expect(bar).toHaveAttribute("aria-valuemax", "8");
    await expect(bar).toHaveAttribute("aria-valuetext", "3 of 8 finished");
  },
};

export const ShowsHowMuchIsDoneInWords: Story = {
  args: Counted.args,
  play: async ({ canvas }) => {
    await expect(canvas.getByText("3 of 8 finished")).toBeVisible();
  },
};

export const FillsAsMuchAsIsDone: Story = {
  args: Counted.args,
  play: async ({ canvasElement }) => {
    const filled = fill(canvasElement).getBoundingClientRect().width;

    await expect(filled / track(canvasElement).clientWidth).toBeCloseTo(3 / 8, 2);
  },
};

export const FillsNothingWhenNoneIsDone: Story = {
  args: { ...Counted.args, value: 0, valueText: "0 of 8 finished" },
  play: async ({ canvasElement }) => {
    await expect(fill(canvasElement).getBoundingClientRect().width).toBe(0);
  },
};

export const EdgeShowsTheFillInForcedColors: Story = {
  args: Counted.args,
  play: async ({ canvasElement }) => {
    await expect(
      computedStyle(fill(canvasElement), "background-color", "border-top-color"),
    ).toEqual({
      "background-color": whenForced(
        systemColor("Canvas"),
        resolvedColor("progress.fill", canvasElement),
      ),
      "border-top-color": whenForced(systemColor("CanvasText"), "rgba(0, 0, 0, 0)"),
    });
  },
};

export const EdgesMeetToFillTheBar: Story = {
  args: Counted.args,
  play: async ({ canvasElement }) => {
    const { borderTopWidth, borderBottomWidth, height } = getComputedStyle(fill(canvasElement));

    await expect(height).toBe("4px");
    await expect(parseFloat(borderTopWidth) + parseFloat(borderBottomWidth)).toBe(4);
  },
};

export const NotKnownYetSaysNoAmount: Story = {
  args: NotKnownYet.args,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("progressbar", { name: "Preparing runs" })).not.toHaveAttribute(
      "aria-valuenow",
    );
  },
};

export const NotKnownYetPulsesWithoutAFill: Story = {
  args: NotKnownYet.args,
  play: async ({ canvasElement }) => {
    await expect(fill(canvasElement)).not.toBeVisible();
    await expect(track(canvasElement)).toHaveStyle({ animationName: "pulse" });
  },
};
