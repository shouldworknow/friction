import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";

import { Loading, loadingDelay, Skeleton } from "./Loading.tsx";

const meta = {
  title: "Components/Feedback/Loading",
  component: Loading,
  subcomponents: { Skeleton },
  tags: ["draft"],
} satisfies Meta<typeof Loading>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * A view that takes long enough to notice says what's loading, once it does.
 * Before then, nothing flashes. Its status is there from the start, so
 * assistive technologies announce the message when it appears.
 */
export const Findings: Story = {
  args: { label: "Loading Findings" },
  play: async ({ canvas }) => {
    const status = canvas.getByRole("status");
    await expect(status).toBeEmptyDOMElement();
    await waitFor(() => expect(status).toHaveTextContent("Loading Findings"), {
      timeout: loadingDelay * 3,
    });

    // It turns steadily. Every test runs with reduced motion, so this checks
    // that it stays still then: it turns once, in no time.
    const icon = status.querySelector("span")!;
    const style = getComputedStyle(icon);
    await expect(style.animationName).toBe("spin");
    await expect(matchMedia("(prefers-reduced-motion: reduce)").matches).toBe(true);
    await expect(style.animationIterationCount).toBe("1");
  },
};

/**
 * A list that's loading stands in its shape, so nothing jumps when it
 * arrives. Like a view's, it appears once loading takes long enough to
 * notice, and assistive technologies hear what's loading, not the shapes.
 */
export const ListSkeleton: Story = {
  name: "List skeleton",
  args: { label: "Loading Findings" },
  render: (args) => <Skeleton label={args.label} rows={4} />,
  play: async ({ canvas }) => {
    const status = canvas.getByRole("status");
    await expect(status).toBeEmptyDOMElement();
    await waitFor(() => expect(status).toHaveTextContent("Loading Findings"), {
      timeout: loadingDelay * 3,
    });
    const rows = status.querySelectorAll("[data-row]");
    await expect(rows).toHaveLength(4);
    await expect(rows[0]).toHaveAttribute("aria-hidden", "true");
    // Names of different lengths, as real ones are.
    const widths = [...rows].map(
      (row) =>
        Math.round(
          (row.firstElementChild!.getBoundingClientRect().width /
            row.getBoundingClientRect().width) *
            100,
        ) / 100,
    );
    await expect(widths).toEqual([0.67, 0.5, 0.75, 0.67]);
  },
};
