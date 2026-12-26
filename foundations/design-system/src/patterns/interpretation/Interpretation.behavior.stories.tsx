import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";

import { resolvedColor, systemColor, whenForced } from "../../components/testing.ts";
import { SeveralParts, WhyItMatters } from "./Interpretation.stories.tsx";

const meta = {
  title: "Patterns/Interpretation",
  tags: ["!dev", "!autodocs"],
  render: WhyItMatters.render,
} satisfies Meta;

export default meta;
type Story = StoryObj;
type Canvas = Parameters<NonNullable<Story["play"]>>[0]["canvas"];

const region = (canvas: Canvas) =>
  canvas.getByRole("region", { name: "Friction’s interpretation" });

const heading = (canvas: Canvas) =>
  canvas.getByRole("heading", { level: 3, name: "Why it matters" });

const fontSize = (element: Element) => Number.parseFloat(getComputedStyle(element).fontSize);

export const RegionIsNamedByItsAuthor: Story = {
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

export const PartsShareOneAuthor: Story = {
  render: SeveralParts.render,
  play: async ({ canvas }) => {
    await expect(canvas.getAllByText("Friction’s interpretation")).toHaveLength(1);
    await expect(
      within(region(canvas))
        .getAllByRole("heading", { level: 3 })
        .map(({ textContent }) => textContent),
    ).toEqual(["Why it matters", "What might help"]);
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
