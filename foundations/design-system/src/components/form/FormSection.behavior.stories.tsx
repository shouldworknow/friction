import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";

import { Narrow, Settings } from "./FormSection.stories.tsx";

const meta = {
  title: "Components/Forms/Form section",
  tags: ["!dev", "!autodocs"],
  render: Settings.render,
} satisfies Meta;

export default meta;

type Canvas = Parameters<NonNullable<StoryObj["play"]>>[0]["canvas"];

const systemSection = (canvas: Canvas) => canvas.getByRole("group", { name: "System" });

const heading = (canvas: Canvas) => within(systemSection(canvas)).getByRole("heading");

const firstLabel = (canvas: Canvas) => within(systemSection(canvas)).getByText("Name");

export const DescribedByWhatItIsFor: StoryObj = {
  play: async ({ canvas }) => {
    await expect(systemSection(canvas)).toHaveAccessibleDescription(
      "Where the actors reach the software Friction investigates.",
    );
  },
};

export const HeadingIsLevelTwo: StoryObj = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: "System", level: 2 })).toBeVisible();
  },
};

export const FieldsStartLevelWithTheHeading: StoryObj = {
  play: async ({ canvas }) => {
    const name = heading(canvas).getBoundingClientRect();
    const label = firstLabel(canvas).getBoundingClientRect();

    await expect(label.left).toBeGreaterThan(name.right);
    await expect(Math.round(label.top)).toBe(Math.round(name.top));
  },
};

export const NarrowFieldsSitBeneathTheHeading: StoryObj = {
  render: Narrow.render,
  play: async ({ canvas }) => {
    const label = firstLabel(canvas).getBoundingClientRect();

    await expect(label.top).toBeGreaterThanOrEqual(heading(canvas).getBoundingClientRect().bottom);
  },
};
