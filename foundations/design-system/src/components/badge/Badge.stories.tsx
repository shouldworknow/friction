import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  Bot,
  CircleCheck,
  CircleX,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
  UserRound,
} from "lucide-react";
import { expect } from "storybook/test";

import { Inline } from "../layout/Layout.tsx";
import { resolvedColor, systemColor, whenForced } from "../testing.ts";
import { Badge } from "./Badge.tsx";

const meta = {
  title: "Components/Data/Badge",
  component: Badge,
  tags: ["draft"],
  argTypes: {
    icon: {
      control: "select",
      options: ["None", "Bot", "UserRound", "TrendingUp", "TrendingDown"],
      mapping: { None: undefined, Bot, UserRound, TrendingUp, TrendingDown },
    },
  },
} satisfies Meta<typeof Badge>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Try each prop. */
export const Playground: Story = {
  args: { tone: "interpretation", tentative: true, children: "Hypothesis" },
};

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
      whenForced(systemColor("CanvasText"), resolvedColor("interpretation.text", canvasElement)),
    );
  },
};

/**
 * An outcome, such as a check that passed or failed, in the tones notices and
 * toasts use. Each has an icon, so the color never says it alone.
 */
export const Outcomes: Story = {
  args: { children: "Passed" },
  render: () => (
    <Inline gap={2} align="center">
      <Badge tone="success" icon={CircleCheck}>
        Passed
      </Badge>
      <Badge tone="warning" icon={TriangleAlert}>
        Interrupted
      </Badge>
      <Badge tone="error" icon={CircleX}>
        Failed
      </Badge>
    </Inline>
  ),
  play: async ({ canvas, canvasElement }) => {
    for (const [label, tone] of [
      ["Passed", "success"],
      ["Interrupted", "warning"],
      ["Failed", "error"],
    ] as const) {
      const badge = canvas.getByText(label);
      await expect(getComputedStyle(badge).backgroundColor).toBe(
        whenForced(systemColor("Canvas"), resolvedColor(`${tone}.surface`, canvasElement)),
      );
    }
  },
};

/**
 * A change for better or worse, such as an Improvement or a Regression, takes
 * a color of its own and an icon whose shape says which way, so the color
 * never says it alone. In a dense view, such as a table, it drops its tint.
 */
export const ImprovementOrRegression: Story = {
  name: "Improvement or Regression",
  args: { children: "Improvement" },
  render: () => (
    <Inline gap={2} align="center">
      <Badge tone="better" icon={TrendingUp}>
        Improvement
      </Badge>
      <Badge tone="worse" icon={TrendingDown}>
        Regression
      </Badge>
      <Badge tone="better" icon={TrendingUp} plain>
        2 Improvements
      </Badge>
    </Inline>
  ),
  play: async ({ canvas, canvasElement }) => {
    const better = canvas.getByText("Improvement");
    const worse = canvas.getByText("Regression");
    await expect(getComputedStyle(better).color).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("change.better", canvasElement)),
    );
    await expect(getComputedStyle(worse).color).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("change.worse", canvasElement)),
    );
    // Told apart by shape too, which assistive technologies skip.
    const shapes = [better, worse].map((badge) => badge.querySelector("svg[aria-hidden=true]"));
    await expect(shapes[0]?.innerHTML).not.toBe(shapes[1]?.innerHTML);
    await expect(getComputedStyle(canvas.getByText("2 Improvements")).borderTopStyle).toBe("none");
  },
};
