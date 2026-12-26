import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";

import { settled } from "../testing.ts";
import { Breadcrumbs } from "./Breadcrumbs.tsx";

const meta = {
  title: "Components/Navigation/Breadcrumbs",
  component: Breadcrumbs,
  args: {
    trail: [
      { label: "Plan the next cycle", href: "#investigation" },
      { label: "Findings", href: "#findings" },
    ],
    current: "Agents plan against an end date the server quietly changed",
  },
} satisfies Meta<typeof Breadcrumbs>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Try each prop. */
export const Playground: Story = {
  args: {
    trail: [{ label: "Checkout timeouts", href: "#investigation" }],
    current: "Run 3",
  },
};

/**
 * A finding, beneath its investigation and the investigation's findings. Each
 * step above it is a link; the current page isn't.
 */
export const FindingInItsInvestigation: Story = {
  name: "A finding in its investigation",
  play: async ({ userEvent }) => {
    await userEvent.tab();
    await settled();
  },
};

/** A page with nothing above it, such as one of a workspace's views, has its name alone. */
export const WithoutATrail = {
  name: "Without a trail",
  args: { trail: [], current: "Findings" },
} satisfies Story;

const narrow: Decorator = (Story) => (
  <div style={{ width: 360 }}>
    <Story />
  </div>
);

/** In a narrow space the current page shortens, and the trail stays on one line. */
export const Narrow = {
  decorators: [narrow],
} satisfies Story;

/**
 * With a long trail, the steps above the current page shorten too, once it's
 * down to a readable length.
 */
export const LongTrail = {
  name: "Long trail",
  args: {
    trail: [
      { label: "Plan the next cycle for the web team after the holidays", href: "#investigation" },
      { label: "Findings", href: "#findings" },
    ],
  },
  decorators: [narrow],
} satisfies Story;
