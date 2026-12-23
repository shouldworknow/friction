import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { computedStyle, focusedControlStyle, resolvedLength, settled } from "../testing.ts";
import { Breadcrumbs } from "./Breadcrumbs.tsx";

const meta = {
  title: "Components/Navigation/Breadcrumbs",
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
  play: async ({ canvas, canvasElement, userEvent }) => {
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
    await settled();
    const focused = focusedControlStyle(canvasElement);
    await expect(computedStyle(first, ...Object.keys(focused))).toEqual(focused);
  },
};

const narrow: Decorator = (Story) => (
  <div style={{ width: 360 }}>
    <Story />
  </div>
);

/** In a narrow space the current page shortens, and the trail stays on one line. */
export const Narrow: Story = {
  decorators: [narrow],
  play: async ({ canvas }) => {
    const trail = canvas.getByRole("navigation", { name: "Breadcrumb" });
    const current = canvas.getByText("Agents plan against an end date the server quietly changed");
    await expect(current.scrollWidth).toBeGreaterThan(current.clientWidth);
    for (const link of canvas.getAllByRole("link")) {
      await expect(link.scrollWidth).toBe(link.clientWidth);
    }
    await expect(trail.scrollWidth).toBe(trail.clientWidth);
  },
};

/**
 * With a long trail, the steps above the current page shorten too, once it's
 * down to a readable length.
 */
export const LongTrail: Story = {
  name: "Long trail",
  args: {
    trail: [
      { label: "Plan the next cycle for the web team after the holidays", href: "#investigation" },
      { label: "Findings", href: "#findings" },
    ],
  },
  decorators: [narrow],
  play: async ({ canvas, canvasElement }) => {
    const trail = canvas.getByRole("navigation", { name: "Breadcrumb" });
    const investigation = canvas.getByRole("link", {
      name: "Plan the next cycle for the web team after the holidays",
    });
    const current = canvas.getByText("Agents plan against an end date the server quietly changed");
    await expect(investigation.scrollWidth).toBeGreaterThan(investigation.clientWidth);
    await expect(`${current.clientWidth}px`).toBe(resolvedLength("sizes.shortened", canvasElement));
    await expect(trail.scrollWidth).toBe(trail.clientWidth);
  },
};
