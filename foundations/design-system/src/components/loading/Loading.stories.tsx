import type { Meta, StoryObj } from "@storybook/react-vite";

import { Loading, loadingDelay, Skeleton } from "./Loading.tsx";

const meta = {
  title: "Components/Feedback/Loading",
  component: Loading,
  subcomponents: { Skeleton },
} satisfies Meta<typeof Loading>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * A view that takes long enough to notice says what's loading, once it does.
 * Before then, nothing flashes. Its status is there from the start, so
 * assistive technologies announce the message when it appears.
 */
export const Findings: Story = {
  args: { label: "Loading findings" },
  play: async ({ canvas }) => {
    await canvas.findByText("Loading findings", {}, { timeout: loadingDelay * 3 });
  },
};

/**
 * A list that's loading stands in its shape, so nothing jumps when it
 * arrives. Like a view's, it appears once loading takes long enough to
 * notice, and assistive technologies hear what's loading, not the shapes.
 */
export const ListSkeleton = {
  name: "List skeleton",
  args: { label: "Loading findings" },
  render: (args) => <Skeleton label={args.label} rows={4} />,
  play: async ({ canvas }) => {
    await canvas.findByText("Loading findings", {}, { timeout: loadingDelay * 3 });
  },
} satisfies Story;
