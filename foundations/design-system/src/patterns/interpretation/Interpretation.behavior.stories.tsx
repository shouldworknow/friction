import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { resolvedColor, systemColor, whenForced } from "../../components/testing.ts";
import { WhyItMatters } from "./Interpretation.stories.tsx";
import type { Interpretation } from "./Interpretation.tsx";

const meta = {
  title: "Patterns/Interpretation",
  tags: ["!dev", "!autodocs"],
  args: WhyItMatters.args,
  render: WhyItMatters.render,
} satisfies Meta<typeof Interpretation>;

export default meta;
type Story = StoryObj<typeof meta>;
type Canvas = Parameters<NonNullable<Story["play"]>>[0]["canvas"];

const region = (canvas: Canvas) =>
  canvas.getByRole("region", { name: "Friction’s interpretation: Why it matters" });

const heading = (canvas: Canvas) =>
  canvas.getByRole("heading", { level: 3, name: "Why it matters" });

const fontSize = (element: Element) => Number.parseFloat(getComputedStyle(element).fontSize);

export const RegionIsNamedByItsAuthorAndHeading: Story = {
  play: async ({ canvas }) => {
    await expect(region(canvas)).toHaveTextContent("Nothing in the reply");
  },
};

export const AuthorComesBeforeTheHeading: Story = {
  play: async ({ canvas }) => {
    const author = canvas.getByText("Friction’s interpretation");

    await expect(author.compareDocumentPosition(heading(canvas))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  },
};

export const HeadingIsNoSmallerThanItsText: Story = {
  play: async ({ canvas }) => {
    const text = canvas.getByText(/^Nothing in the reply/u);

    await expect(fontSize(heading(canvas))).toBeGreaterThanOrEqual(fontSize(text));
  },
};

export const EdgeTakesTheAccent: Story = {
  play: async ({ canvas, canvasElement }) => {
    await expect(getComputedStyle(region(canvas)).borderInlineStartColor).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("interpretation.edge", canvasElement)),
    );
  },
};
