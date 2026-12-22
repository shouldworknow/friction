import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { Reading } from "../../components/layout/Layout.tsx";
import { resolvedColor, systemColor, whenForced } from "../../components/testing.ts";
import { Interpretation } from "./Interpretation.tsx";

const meta = {
  title: "Patterns/Interpretation",
  component: Interpretation,
  tags: ["draft"],
} satisfies Meta<typeof Interpretation>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Try each prop. */
export const Playground: Story = {
  args: {
    heading: "Why it might happen",
    level: 3,
    tentative: true,
    children:
      "The reply names the cycle’s dates but not the team’s capacity, so the agents had nothing to check against.",
  },
  render: (args) => (
    <Reading>
      <Interpretation {...args} />
    </Reading>
  ),
};

/**
 * What Friction concluded, set apart from what it observed. The heading says
 * what the interpretation is about, and every interpretation names Friction as
 * its author.
 */
export const WhyItMatters: Story = {
  name: "Why it matters",
  args: {
    heading: "Why it matters",
    level: 3,
    children: (
      <p>
        Nothing in the reply gave the agents a reason to check. Someone reviewing the draft sees a
        full cycle with an idle last week, and is more likely to blame the agent than the server.
      </p>
    ),
  },
  render: (args) => (
    <Reading>
      <Interpretation {...args} />
    </Reading>
  ),
  play: async ({ canvas, canvasElement }) => {
    const region = canvas.getByRole("region", {
      name: "Friction’s interpretation: Why it matters",
    });
    // Its heading is only what it's about, with its author above it.
    const heading = canvas.getByRole("heading", { level: 3, name: "Why it matters" });
    const author = canvas.getByText("Friction’s interpretation");
    await expect(author.compareDocumentPosition(heading)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    await expect(heading).not.toContainElement(author);
    // Set no smaller than what follows it, so it reads as a heading.
    const body = region.querySelector("p")!;
    await expect(Number.parseFloat(getComputedStyle(heading).fontSize)).toBeGreaterThanOrEqual(
      Number.parseFloat(getComputedStyle(body).fontSize),
    );
    await expect(region).toHaveTextContent("Nothing in the reply");
    await expect(getComputedStyle(region).borderInlineStartColor).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("interpretation.edge", canvasElement)),
    );
  },
};
