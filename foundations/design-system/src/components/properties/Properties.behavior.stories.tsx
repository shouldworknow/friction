import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { lefts, present } from "../testing.ts";
import { ActorConfiguration, InSections, LongLabel } from "./Properties.stories.tsx";

const meta = {
  title: "Components/Data/Properties",
  tags: ["!dev", "!autodocs"],
  render: ActorConfiguration.render,
} satisfies Meta;

export default meta;

const boxOf = (element: Element) => element.getBoundingClientRect();

async function expectWrapped(element: HTMLElement) {
  const oneLine = Number.parseFloat(getComputedStyle(element).lineHeight);
  await expect(boxOf(element).height).toBeGreaterThan(oneLine);
}

export const EachValueHasATerm: StoryObj = {
  play: async ({ canvas }) => {
    const terms = canvas.getAllByRole("term").map((term) => term.textContent);
    await expect(terms).toEqual(["Model", "Tools", "Duration", "Instructions"]);
  },
};

export const LabelsAndValuesLineUpInColumns: StoryObj = {
  play: async ({ canvas }) => {
    const labels = canvas.getAllByRole("term");
    const values = canvas.getAllByRole("definition");

    await expect(lefts(labels).size).toBe(1);
    await expect(lefts(values).size).toBe(1);
    await expect(boxOf(present(values[0])).left).toBeGreaterThan(
      boxOf(canvas.getByText("Instructions")).right,
    );
  },
};

export const LongValueWraps: StoryObj = {
  play: async ({ canvas }) => {
    const instructions = canvas.getByText(/^Prepare the team’s next cycle/u);

    await expectWrapped(instructions);
    await expect(instructions.scrollWidth).toBe(instructions.clientWidth);
  },
};

export const LongLabelWrapsToLeaveItsValueRoom: StoryObj = {
  render: LongLabel.render,
  play: async ({ canvas }) => {
    const label = canvas.getByText("Most tool calls in a step");
    const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);

    await expect(boxOf(label).width).toBeLessThanOrEqual(8 * rem);
    await expectWrapped(label);
  },
};

export const EachSectionHasAHeading: StoryObj = {
  render: InSections.render,
  play: async ({ canvas }) => {
    const titles = canvas.getAllByRole("heading", { level: 3 }).map((title) => title.textContent);
    await expect(titles).toEqual(["Actor", "Run"]);
  },
};

export const ValuesLineUpAcrossSections: StoryObj = {
  render: InSections.render,
  play: async ({ canvas }) => {
    const values = canvas.getAllByRole("definition");

    await expect(values).toHaveLength(4);
    await expect(lefts(values).size).toBe(1);
  },
};
