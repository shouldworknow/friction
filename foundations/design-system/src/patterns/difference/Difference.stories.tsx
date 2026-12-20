import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { Inline } from "../../components/layout/Layout.tsx";
import { resolvedColor, systemColor, whenForced } from "../../components/testing.ts";
import { Difference } from "./Difference.tsx";

const meta = {
  title: "Patterns/Difference",
  component: Difference,
  tags: ["draft"],
} satisfies Meta<typeof Difference>;

export default meta;
type Story = StoryObj<typeof meta>;

const kinds = ["improvement", "regression", "inconclusive"] as const;

/**
 * Each difference in a Comparison is an Improvement, a Regression or
 * inconclusive. A label, a shape and a color tell them apart, so none relies
 * on color alone.
 */
export const InAComparison: Story = {
  args: { kind: "improvement" },
  render: () => (
    <Inline gap={2} align="center">
      {kinds.map((kind) => (
        <Difference key={kind} kind={kind} />
      ))}
    </Inline>
  ),
  play: async ({ canvas, canvasElement }) => {
    const labels = ["Improvement", "Regression", "Inconclusive"];
    const badges = labels.map((label) => canvas.getByText(label));
    const shapes = badges.map((badge) => {
      const icon = badge.querySelector("svg");
      return icon?.getAttribute("aria-hidden") === "true" ? icon.innerHTML : undefined;
    });
    await expect(new Set(shapes).size).toBe(3);
    await expect(shapes).not.toContain(undefined);
    for (const [index, kind] of kinds.entries()) {
      await expect(getComputedStyle(badges[index]!).color).toBe(
        whenForced(systemColor("CanvasText"), resolvedColor(`difference.${kind}`, canvasElement)),
      );
    }
  },
};
