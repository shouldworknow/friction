import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";

import { Text } from "../text/Text.tsx";
import { computedStyle, settled } from "../testing.ts";
import { Disclosure } from "./Disclosure.tsx";

const meta = {
  title: "Components/Disclosure",
  component: Disclosure,
  tags: ["draft"],
  args: {
    summary: "Run configuration",
    onOpenChange: fn(),
    children: (
      <Text as="p" variant="supporting">
        Claude, with the browser tool, against tracker.example.com, from a clean workspace.
      </Text>
    ),
  },
} satisfies Meta<typeof Disclosure>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * Detail shown or hidden in place, by clicking its summary or with Enter or
 * Space. Its chevron turns to point at it, and focus underlines the summary.
 */
export const Toggle: Story = {
  play: async ({ args, canvas, userEvent }) => {
    const trigger = canvas.getByRole("button", { name: "Run configuration" });
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    const detail = canvas.getByText(/Claude, with the browser tool/, { selector: "p" });
    await expect(detail).not.toBeVisible();

    await userEvent.tab();
    await settled();
    await expect(
      computedStyle(canvas.getByText("Run configuration"), "text-decoration-line"),
    ).toEqual({
      "text-decoration-line": "underline",
    });
    await userEvent.keyboard("{Enter}");
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await expect(detail).toBeVisible();
    await expect(args.onOpenChange).toHaveBeenLastCalledWith(true);
    // Lined up with the summary, past the chevron.
    await expect(detail.getBoundingClientRect().left).toBe(
      canvas.getByText("Run configuration").getBoundingClientRect().left,
    );
  },
};

/** Shown from the start, when the detail is usually wanted. */
export const Open: Story = {
  args: { defaultOpen: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: "Run configuration" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  },
};

/** The browser's find-in-page reaches hidden detail, and shows it. */
export const FoundInPage: Story = {
  play: async ({ canvasElement }) => {
    const panel = canvasElement.querySelector("[hidden]");
    await expect(panel).toHaveAttribute("hidden", "until-found");
  },
};
