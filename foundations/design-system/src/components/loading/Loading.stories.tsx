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

    // It turns steadily, and with reduced motion, as here, turns once in no time and stays still.
    const icon = status.querySelector("span")!;
    const style = getComputedStyle(icon);
    await expect(style.animationName).toBe("spin");
    await expect(style.animationIterationCount).toBe(
      matchMedia("(prefers-reduced-motion: reduce)").matches ? "1" : "infinite",
    );
  },
};
