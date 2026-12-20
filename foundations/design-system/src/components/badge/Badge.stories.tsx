import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { Inline } from "../layout/Layout.tsx";
import { resolvedColor, systemColor, whenForced } from "../testing.ts";
import { Badge } from "./Badge.tsx";

const meta = {
  title: "Components/Badge",
  component: Badge,
  tags: ["draft"],
} satisfies Meta<typeof Badge>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A neutral badge classifies without drawing attention, such as an Actor's kind. */
export const Neutral: Story = {
  args: { children: "AI agent" },
  play: async ({ canvas, canvasElement }) => {
    const badge = canvas.getByText("AI agent");
    await expect(getComputedStyle(badge).color).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("text.muted", canvasElement)),
    );
    await expect(getComputedStyle(badge).borderTopStyle).toBe("solid");
  },
};

/**
 * A Hypothesis is Friction's own, unsettled explanation: it takes the accent,
 * and a dashed edge marks it as tentative.
 */
export const Hypothesis: Story = {
  args: { children: "Hypothesis" },
  render: () => (
    <Inline gap={2} align="center">
      <Badge tone="interpretation" tentative>
        Hypothesis
      </Badge>
      <Badge tone="interpretation">Confirmed</Badge>
    </Inline>
  ),
  play: async ({ canvas, canvasElement }) => {
    const hypothesis = canvas.getByText("Hypothesis");
    await expect(getComputedStyle(hypothesis).borderTopStyle).toBe("dashed");
    await expect(getComputedStyle(canvas.getByText("Confirmed")).borderTopStyle).toBe("solid");
    await expect(getComputedStyle(hypothesis).color).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("interpretation.text", canvasElement)),
    );
    await expect(getComputedStyle(hypothesis).borderTopColor).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("interpretation.edge", canvasElement)),
    );
  },
};
