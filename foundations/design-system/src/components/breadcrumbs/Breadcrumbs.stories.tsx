import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { Breadcrumbs } from "./Breadcrumbs.tsx";

const meta = {
  title: "Components/Breadcrumbs",
  component: Breadcrumbs,
  tags: ["draft"],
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

/** Where a view sits, from the Investigation down to the current page, which isn't a link. */
export const Finding: Story = {
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByRole("navigation", { name: "Breadcrumb" })).toBeVisible();
    await expect(canvas.getAllByRole("listitem")).toHaveLength(3);
    await expect(canvas.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "#investigation",
      "#findings",
    ]);
    const current = canvas.getByText("Agents plan against an end date the server quietly changed");
    await expect(current).toHaveAttribute("aria-current", "page");

    await userEvent.tab();
    const first = canvas.getByRole("link", { name: "Plan the next cycle" });
    await expect(first).toHaveFocus();
    await expect(getComputedStyle(first).textDecorationLine).toBe("underline");
  },
};

/** In a narrow space the current page shortens, and the trail stays on one line. */
export const Narrow: Story = {
  decorators: [
    (Story) => (
      <div style={{ width: 360 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvas }) => {
    const trail = canvas.getByRole("navigation", { name: "Breadcrumb" });
    const current = canvas.getByText("Agents plan against an end date the server quietly changed");
    await expect(current.scrollWidth).toBeGreaterThan(current.clientWidth);
    await expect(trail.scrollWidth).toBe(trail.clientWidth);
  },
};
