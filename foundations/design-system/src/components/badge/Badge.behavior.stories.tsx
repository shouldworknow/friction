import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import type { ColorToken } from "../../../styled-system/types";
import { present, resolvedColor, systemColor, whenForced } from "../testing.ts";
import { Hypothesis, ImprovementOrRegression, Neutral } from "./Badge.stories.tsx";
import { Badge } from "./Badge.tsx";

const meta = {
  title: "Components/Data/Badge",
  tags: ["!dev", "!autodocs"],
  args: Neutral.args,
  render: (args) => <Badge {...args} />,
} satisfies Meta<typeof Badge>;

export default meta;
type Story = StoryObj<typeof meta>;

async function expectColor(badge: HTMLElement, color: ColorToken) {
  await expect(getComputedStyle(badge).color).toBe(
    whenForced(systemColor("CanvasText"), resolvedColor(color, present(badge.parentElement))),
  );
}

export const InterpretationTakesTheAccent: Story = {
  render: Hypothesis.render,
  play: async ({ canvas }) => {
    await expectColor(canvas.getByText("Hypothesis"), "interpretation.text");
  },
};

export const OnlyATentativeBadgeHasADashedEdge: Story = {
  render: Hypothesis.render,
  play: async ({ canvas }) => {
    const hypothesis = canvas.getByText("Hypothesis");
    const { color, borderTopColor } = getComputedStyle(hypothesis);

    await expect(hypothesis).toHaveStyle({ borderTopStyle: "dashed" });
    await expect(borderTopColor).toBe(color);
    await expect(canvas.getByText("Confirmed")).toHaveStyle({ borderTopStyle: "solid" });
  },
};

export const BetterAndWorseHaveTheirOwnColors: Story = {
  render: ImprovementOrRegression.render,
  play: async ({ canvas }) => {
    await expectColor(canvas.getByText("Improvement"), "change.better");
    await expectColor(canvas.getByText("Regression"), "change.worse");
  },
};

export const BetterAndWorseDifferByShapeToo: Story = {
  render: ImprovementOrRegression.render,
  play: async ({ canvas }) => {
    const shape = (label: string) =>
      present(canvas.getByText(label).querySelector("svg[aria-hidden=true]")).innerHTML;

    await expect(shape("Improvement")).not.toBe(shape("Regression"));
  },
};
