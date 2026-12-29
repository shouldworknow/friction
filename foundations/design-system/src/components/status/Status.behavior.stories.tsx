import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";

import type { ColorToken } from "../../../styled-system/types";
import { part, present, resolvedColor, systemColor, whenForced } from "../testing.ts";
import { InAnInvestigation, Progressing } from "./Status.stories.tsx";

const meta = {
  title: "Components/Feedback/Status",
  tags: ["!dev", "!autodocs"],
  render: InAnInvestigation.render,
} satisfies Meta;

export default meta;
type Canvas = Parameters<NonNullable<StoryObj["play"]>>[0]["canvas"];

async function expectColor(canvas: Canvas, status: string, color: ColorToken) {
  const cell = canvas.getByRole("cell", { name: status });
  await expect(getComputedStyle(present(cell.querySelector(part("status", "root")))).color).toBe(
    whenForced(systemColor("CanvasText"), resolvedColor(color, cell)),
  );
}

export const DetailReadsOnFromTheStatus: StoryObj = {
  play: async ({ canvas }) => {
    const statuses = canvas.getAllByRole("cell").map((cell) => cell.textContent);
    await expect(statuses).toEqual([
      "Finished in 18 steps",
      "Finished in 1 step",
      "Interrupted after step 9",
      "Interrupted before step 1",
      "Running at step 14",
      "Running",
      "Waiting",
    ]);
  },
};

export const AttentionIsAmber: StoryObj = {
  play: ({ canvas }) => expectColor(canvas, "Interrupted after step 9", "warning.text"),
};

export const DoneIsNeutral: StoryObj = {
  play: ({ canvas }) => expectColor(canvas, "Finished in 18 steps", "text.default"),
};

const icon = (canvasElement: HTMLElement) =>
  present(canvasElement.querySelector(part("status", "icon")));

export const ActiveIconTurnsOnceThenRests: StoryObj = {
  render: Progressing.render,
  play: async ({ canvasElement }) => {
    await expect(icon(canvasElement)).toHaveStyle({
      animationName: "spin",
      animationIterationCount: "1",
    });

    await Promise.all(
      icon(canvasElement)
        .getAnimations()
        .map(({ finished }) => finished),
    );

    // On a busy machine, the finished turn can stay in the computed style for one more frame.
    await waitFor(() => expect(icon(canvasElement)).toHaveStyle({ transform: "none" }));
  },
};

export const ProgressStartsANewTurn: StoryObj = {
  render: Progressing.render,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const before = icon(canvasElement);

    await userEvent.click(canvas.getByRole("button", { name: "Take a step" }));

    await expect(canvasElement).toHaveTextContent("Running at step 4");
    await expect(icon(canvasElement)).not.toBe(before);
  },
};
