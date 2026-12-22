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
    await expect(canvas.getByRole("heading", { level: 3 })).toHaveTextContent("Why it matters");
    await expect(canvas.getByText("Friction’s interpretation")).toBeVisible();
    await expect(region).toHaveTextContent("Nothing in the reply");
    await expect(getComputedStyle(region).borderInlineStartColor).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("interpretation.edge", canvasElement)),
    );
  },
};
