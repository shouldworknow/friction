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

import { Inline } from "../layout/Layout.tsx";
import { Badge } from "./Badge.tsx";

const meta = {
  title: "Components/Data/Badge",
  component: Badge,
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

/** A neutral badge classifies without drawing attention, such as an actor's kind. */
export const Neutral: Story = {
  args: { children: "AI agent" },
};

/**
 * A hypothesis is Friction's own, unsettled explanation: it takes the accent,
 * and a dashed edge marks it as tentative.
 */
export const Hypothesis = {
  args: { children: "Hypothesis" },
  render: () => (
    <Inline gap={2} align="center">
      <Badge tone="interpretation" tentative>
        Hypothesis
      </Badge>
      <Badge tone="interpretation">Confirmed</Badge>
    </Inline>
  ),
} satisfies Story;

/**
 * An outcome, such as a check that passed or failed, in the tones notices and
 * toasts use. Each has an icon, so the color never says it alone.
 */
export const Outcomes = {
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
} satisfies Story;

/**
 * A change for better or worse, such as an improvement or a regression, takes
 * a color of its own and an icon whose shape says which way, so the color
 * never says it alone. In a dense view, such as a table, it drops its tint.
 */
export const ImprovementOrRegression = {
  name: "Improvement or regression",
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
        2 improvements
      </Badge>
    </Inline>
  ),
} satisfies Story;
