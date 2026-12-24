import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { present, resolvedColor, systemColor, whenForced } from "../testing.ts";
import { AcrossRuns } from "./Occurrences.stories.tsx";

const meta = {
  title: "Components/Data/Occurrences",
  tags: ["!dev", "!autodocs"],
  render: AcrossRuns.render,
} satisfies Meta;

export default meta;

export const SquaresNameTheRunsThatShowedIt: StoryObj = {
  play: async ({ canvas }) => {
    const names = canvas.getAllByRole("img").map((squares) => squares.getAttribute("aria-label"));
    await expect(names).toEqual([
      "Seen in runs 1, 2, 3 and 5",
      "Seen in runs 1, 2, 3, 4 and 5",
      "Seen in run 3",
      "Seen in no runs",
      "Seen in run 1",
    ]);
  },
};

export const CountFollowsTheSquares: StoryObj = {
  play: async ({ canvas }) => {
    const counts = canvas
      .getAllByRole("img")
      .map((squares) => present(squares.parentElement).textContent);
    await expect(counts).toEqual([
      "4 of 5 runs",
      "5 of 5 runs",
      "1 of 5 runs",
      "0 of 3 runs",
      "1 of 1 run",
    ]);
  },
};

export const PastTenTheCountStandsAlone: StoryObj = {
  play: async ({ canvas }) => {
    const fortyRuns = present(canvas.getByText("26 of 40").closest(".occurrences__root"));
    await expect(fortyRuns.querySelector("svg")).toBeNull();
  },
};

export const WithoutRunsItShowsNothing: StoryObj = {
  play: async ({ canvas }) => {
    await expect(canvas.getByTestId("without-runs")).toBeEmptyDOMElement();
  },
};

export const SquaresKeepTheirColorInForcedColors: StoryObj = {
  play: async ({ canvas, canvasElement }) => {
    const squares = present(canvas.getAllByRole("img")[0]);
    await expect(getComputedStyle(squares).color).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("text.muted", canvasElement)),
    );
  },
};
