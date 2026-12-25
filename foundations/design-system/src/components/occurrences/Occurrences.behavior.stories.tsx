import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { lefts, part, present, resolvedColor, systemColor, whenForced } from "../testing.ts";
import { AcrossRuns } from "./Occurrences.stories.tsx";
import { Occurrences } from "./Occurrences.tsx";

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
    const fortyRuns = present(canvas.getByText("26 of 40").closest(part("occurrences", "root")));
    await expect(fortyRuns.querySelector("svg")).toBeNull();
  },
};

const elevenRuns = Array.from({ length: 11 }, () => true);

export const SquaresShowPastTenWhenAsked: StoryObj = {
  render: () => <Occurrences occurrences={elevenRuns} unit="run" plural="runs" squares />,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("img", { name: /^Seen in runs 1, .+ and 11$/u })).toBeVisible();
  },
};

export const BriefItIsHeardAsItsCountAlone: StoryObj = {
  render: () => <Occurrences occurrences={[true, false]} unit="run" plural="runs" brief />,
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.queryByRole("img")).toBeNull();
    await expect(canvasElement.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    await expect(canvas.getByText("1 of 2")).toBeVisible();
  },
};

export const AlignedCountsLineUp: StoryObj = {
  render: () => (
    <div style={{ display: "grid", gridTemplateColumns: "auto 1fr" }}>
      <Occurrences occurrences={[true]} unit="run" plural="runs" aligned />
      <Occurrences occurrences={[true, true, false, true, true]} unit="run" plural="runs" aligned />
    </div>
  ),
  play: async ({ canvas }) => {
    await expect(lefts(canvas.getAllByText(/^\d of \d$/u)).size).toBe(1);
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
