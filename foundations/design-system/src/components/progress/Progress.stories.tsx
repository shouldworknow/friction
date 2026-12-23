import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { resolvedColor, systemColor, whenForced } from "../testing.ts";
import { Progress } from "./Progress.tsx";

const meta = {
  title: "Components/Feedback/Progress",
  component: Progress,
  tags: ["draft"],
} satisfies Meta<typeof Progress>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Try each prop. */
export const Playground: Story = {
  args: { label: "Runs", value: 3, max: 8, valueText: "3 of 8 finished" },
};

const indicator = (canvas: HTMLElement) => canvas.querySelector(".progress__indicator")!;

/**
 * How much of a task is done, in a neutral fill, and in words beside its
 * label, such as the runs of an investigation that have finished.
 */
export const Counted: Story = {
  args: { label: "Runs", value: 3, max: 8, valueText: "3 of 8 finished" },
  play: async ({ canvas, canvasElement }) => {
    const bar = canvas.getByRole("progressbar", { name: "Runs" });
    await expect(bar).toHaveAttribute("aria-valuenow", "3");
    await expect(bar).toHaveAttribute("aria-valuemax", "8");
    await expect(bar).toHaveAttribute("aria-valuetext", "3 of 8 finished");
    await expect(canvas.getByText("3 of 8 finished")).toBeVisible();
    const done = indicator(canvasElement);
    const track = done.parentElement!;
    await expect(done.getBoundingClientRect().width / track.clientWidth).toBeCloseTo(3 / 8, 2);
    // Forced colors drop the fill, so its edge shows what's done.
    await expect(getComputedStyle(done).backgroundColor).toBe(
      whenForced(systemColor("Canvas"), resolvedColor("progress.fill", canvasElement)),
    );
    await expect(getComputedStyle(done).borderTopColor).toBe(
      whenForced(systemColor("CanvasText"), "rgba(0, 0, 0, 0)"),
    );
    // Its top and bottom edges meet, filling it.
    const { borderTopWidth, borderBottomWidth } = getComputedStyle(done);
    await expect({
      edges: parseFloat(borderTopWidth) + parseFloat(borderBottomWidth),
      height: done.getBoundingClientRect().height,
    }).toEqual({ edges: 4, height: 4 });
  },
};

/** Without words of its own, it says how much is done as a percentage. */
export const Percentage: Story = {
  args: { label: "Recording evidence", value: 40 },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("40%")).toBeVisible();
    await expect(canvas.getByRole("progressbar")).toHaveAttribute("aria-valuetext", "40%");
  },
};

/**
 * Before how much there is to do is known, the bar pulses gently, and says
 * nothing it doesn't know.
 */
export const NotKnownYet: Story = {
  name: "Not known yet",
  args: { label: "Preparing runs", value: null },
  play: async ({ canvas, canvasElement }) => {
    const bar = canvas.getByRole("progressbar", { name: "Preparing runs" });
    await expect(bar).not.toHaveAttribute("aria-valuenow");
    await expect(indicator(canvasElement)).not.toBeVisible();
    await expect(getComputedStyle(indicator(canvasElement).parentElement!).animationName).toBe(
      "pulse",
    );
  },
};

/** What's under way can be said in words while how much isn't known. */
export const SaidInWords: Story = {
  name: "Said in words",
  args: { label: "Runs", value: null, valueText: "Preparing" },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Preparing")).toBeVisible();
    await expect(canvas.getByRole("progressbar")).toHaveAttribute("aria-valuetext", "Preparing");
  },
};

/** Before anything is done, nothing of the bar is filled. */
export const NoneDone: Story = {
  name: "None done",
  // Tests behaviour only: off the sidebar and docs page, still tested.
  tags: ["!dev", "!autodocs"],
  args: { label: "Runs", value: 0, max: 8, valueText: "0 of 8 finished" },
  play: async ({ canvasElement }) => {
    await expect(indicator(canvasElement).getBoundingClientRect().width).toBe(0);
  },
};
