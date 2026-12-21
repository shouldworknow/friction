import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";

import { Loading, loadingDelay } from "./Loading.tsx";

const meta = {
  title: "Components/Loading",
  component: Loading,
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
