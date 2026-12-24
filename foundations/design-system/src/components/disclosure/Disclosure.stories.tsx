import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, waitFor } from "storybook/test";

import { Text } from "../text/Text.tsx";
import {
  computedStyle,
  focusedControlStyle,
  part,
  resolvedLength,
  settled,
  present,
} from "../testing.ts";
import { Disclosure } from "./Disclosure.tsx";

const meta = {
  title: "Components/Data/Disclosure",
  component: Disclosure,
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

/** Try each prop. */
export const Playground: Story = {};

// How far the chevron has turned, in degrees.
const turned = (trigger: HTMLElement) => {
  const { a, b } = new DOMMatrix(
    getComputedStyle(present(trigger.querySelector("span:last-child"))).transform,
  );
  return Math.round((Math.atan2(b, a) * 180) / Math.PI);
};

/**
 * Detail shown or hidden in place, by clicking its summary or with Enter or
 * Space. Its chevron turns down to point at it, and focus tints and underlines
 * the summary.
 */
export const ShownAndHidden: Story = {
  name: "Shown and hidden",
  play: async ({ args, canvas, canvasElement, userEvent }) => {
    const trigger = canvas.getByRole("button", { name: "Run configuration" });
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    const detail = canvas.getByText(/Claude, with the browser tool/, { selector: "p" });
    await expect(detail).not.toBeVisible();

    await userEvent.click(trigger);
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await settled();
    await expect(detail).toBeVisible();
    await expect(turned(trigger)).toBe(0);
    // It grows to its detail's height as it fades in, rather than jumping,
    // and stays that tall, with room beneath it.
    const panel = present(canvasElement.querySelector<HTMLElement>(part("disclosure", "panel")));
    await expect(getComputedStyle(panel).transitionProperty).toBe("height, opacity");
    await expect(panel.offsetHeight).toBe(panel.scrollHeight);
    await expect(panel.getBoundingClientRect().bottom - detail.getBoundingClientRect().bottom).toBe(
      Number.parseFloat(resolvedLength("spacing.2", canvasElement)),
    );
    await userEvent.keyboard(" ");
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await settled();
    await expect(turned(trigger)).toBe(-90);

    trigger.blur();
    await userEvent.tab();
    await settled();
    await expect(
      computedStyle(
        canvas.getByText("Run configuration"),
        "background-color",
        "text-decoration-line",
        "outline-style",
      ),
    ).toEqual(focusedControlStyle(canvasElement));
    await userEvent.keyboard("{Enter}");
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await settled();
    await expect(detail).toBeVisible();
    await expect(args.onOpenChange).toHaveBeenLastCalledWith(true);
    // Lined up with the summary.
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

/** In browsers that support it, find-in-page reaches hidden detail, and shows it. */
export const FoundInPage: Story = {
  name: "Found in the page",
  play: async ({ canvas, canvasElement }) => {
    const panel = present(canvasElement.querySelector("[hidden]"));
    await expect(panel).toHaveAttribute("hidden", "until-found");
    // What the browser does once it finds text inside.
    panel.dispatchEvent(new Event("beforematch", { bubbles: true }));
    await waitFor(() =>
      expect(canvas.getByRole("button", { name: "Run configuration" })).toHaveAttribute(
        "aria-expanded",
        "true",
      ),
    );
  },
};
