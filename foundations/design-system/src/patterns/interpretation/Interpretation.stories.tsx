import type { Meta, StoryObj } from "@storybook/react-vite";

import { Reading } from "../../components/layout/Layout.tsx";
import { Interpretation } from "./Interpretation.tsx";

const meta = {
  title: "Patterns/Interpretation",
  component: Interpretation,
} satisfies Meta<typeof Interpretation>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Try each prop. */
export const Playground: Story = {
  args: {
    title: "Why it might happen",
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
export const WhyItMatters = {
  name: "Why it matters",
  args: {
    title: "Why it matters",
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
} satisfies Story;
