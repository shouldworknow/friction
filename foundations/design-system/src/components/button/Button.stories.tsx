import type { Meta, StoryObj } from "@storybook/react-vite";
import { ChevronLeft, ChevronRight, GitCompareArrows } from "lucide-react";
import { expect, fn, screen, waitFor } from "storybook/test";

import { token } from "../../../styled-system/tokens";
import { Inline } from "../layout/Layout.tsx";
import {
  computedStyle,
  focusBarImage,
  focusedControlStyle,
  forcedColors,
  onPlatform,
  resolvedColor,
  resolvedLength,
  settled,
  systemColor,
  whenForced,
} from "../testing.ts";
import { Button } from "./Button.tsx";

const meta = {
  title: "Components/Button",
  component: Button,
  tags: ["draft"],
  args: { children: "Start Investigation", onClick: fn() },
  argTypes: {
    icon: {
      control: "select",
      options: ["None", "GitCompareArrows", "ChevronRight"],
      mapping: { None: undefined, GitCompareArrows, ChevronRight },
    },
  },
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Try each prop. */
export const Playground: Story = {};

/** The one action that completes a dialog or form. Views use secondary actions. */
export const Primary: Story = {
  args: { tone: "primary" },
  play: async ({ args, canvas, canvasElement, userEvent }) => {
    const button = canvas.getByRole("button", { name: "Start Investigation" });
    await expect(getComputedStyle(button).backgroundColor).toBe(
      whenForced(systemColor("ButtonFace"), resolvedColor("accent.solid", canvasElement)),
    );
    await userEvent.click(button);
    await expect(args.onClick).toHaveBeenCalledOnce();
  },
};

/**
 * Every other action. The default. Its own fill raises it, with a quiet edge
 * and a soft shadow, since its label already says what it is: in dark, a
 * step lighter than a dialog's. Focus tints it and underlines its label.
 */
export const Secondary: Story = {
  args: { children: "Compare" },
  play: async ({ args, canvas, canvasElement, userEvent }) => {
    const button = canvas.getByRole("button", { name: "Compare" });
    await expect(getComputedStyle(button).borderRadius).toBe(
      resolvedLength("radii.md", canvasElement),
    );
    // Forced colors draw every button's edge in the system's colors, without shadows.
    if (!forcedColors()) {
      await expect(getComputedStyle(button).borderTopColor).toBe(
        resolvedColor("border.button", canvasElement),
      );
      await expect(getComputedStyle(button).boxShadow).not.toBe("none");
    }
    await expect(getComputedStyle(button).backgroundColor).toBe(
      whenForced(systemColor("ButtonFace"), resolvedColor("surface.button", canvasElement)),
    );
    await userEvent.tab();
    await expect(button).toHaveFocus();
    await settled();
    const focused = focusedControlStyle(canvasElement);
    await expect(computedStyle(button, ...Object.keys(focused))).toEqual(focused);
    await userEvent.keyboard("{Enter}");
    await expect(args.onClick).toHaveBeenCalledOnce();
  },
};

/**
 * An action within something else, which already shows where it is, such as
 * a toast's "Undo". It has no edge or fill until hovered.
 */
export const Plain: Story = {
  args: { tone: "plain", children: "Undo" },
  play: async ({ args, canvas, canvasElement, userEvent }) => {
    const button = canvas.getByRole("button", { name: "Undo" });
    // Forced colors draw every button's edge in the system's colors.
    if (!forcedColors()) {
      await expect(computedStyle(button, "background-color", "border-top-color")).toEqual({
        "background-color": "rgba(0, 0, 0, 0)",
        "border-top-color": "rgba(0, 0, 0, 0)",
      });
    }
    await userEvent.tab();
    await expect(button).toHaveFocus();
    await settled();
    const focused = focusedControlStyle(canvasElement);
    await expect(computedStyle(button, ...Object.keys(focused))).toEqual(focused);
    await userEvent.keyboard("{Enter}");
    await expect(args.onClick).toHaveBeenCalledOnce();
  },
};

/**
 * Confirms an action that can't be undone, such as deleting an
 * Investigation, in place of a primary one.
 */
export const Destructive: Story = {
  args: { tone: "destructive", children: "Delete Investigation" },
  play: async ({ args, canvas, canvasElement, userEvent }) => {
    const button = canvas.getByRole("button", { name: "Delete Investigation" });
    await expect(getComputedStyle(button).backgroundColor).toBe(
      whenForced(systemColor("ButtonFace"), resolvedColor("destructive.solid", canvasElement)),
    );
    await userEvent.click(button);
    await expect(args.onClick).toHaveBeenCalledOnce();
  },
};

/** An icon leads the label when it helps recognize the action at a glance. */
export const WithIcon: Story = {
  name: "With an icon",
  args: { children: "Compare after a Change", icon: GitCompareArrows },
  play: async ({ canvas }) => {
    const button = canvas.getByRole("button", { name: "Compare after a Change" });
    const icon = button.querySelector("svg");
    await expect(icon).toHaveAttribute("aria-hidden", "true");
    await expect(button.firstElementChild).toBe(icon);
  },
};

/**
 * An icon alone, for familiar actions in a toolbar, such as moving to the
 * next Finding. Its label names it for assistive technologies.
 */
export const IconOnly: Story = {
  name: "Icon only",
  render: () => <Button icon={ChevronRight} label="Next Finding" />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const button = canvas.getByRole("button", { name: "Next Finding" });
    const { width, height } = button.getBoundingClientRect();
    await expect(width).toBe(height);
    await expect(`${height}px`).toBe(resolvedLength("sizes.control", canvasElement));
    // Without a label to underline, a bar beneath the icon shows focus, and
    // a tooltip shows the name.
    await userEvent.tab();
    await expect(button).toHaveFocus();
    const tooltip = await screen.findByText("Next Finding");
    await waitFor(() => expect(tooltip).toBeVisible());
    await settled();
    const focused = focusedControlStyle(canvasElement);
    await expect(computedStyle(button, ...Object.keys(focused))).toEqual(focused);
    await expect(getComputedStyle(button).backgroundImage).toBe(focusBarImage(canvasElement));
    await expect(tooltip.getBoundingClientRect().top).toBeGreaterThan(
      button.getBoundingClientRect().bottom,
    );
    // Its name stays on the button, so it's announced once.
    await expect(tooltip.closest("[aria-hidden=true]")).not.toBeNull();
  },
};

/**
 * Keys that do the same show in its tooltip, as the person's platform names
 * them, and assistive technologies hear them with its name.
 */
export const IconOnlyWithShortcut: Story = {
  name: "Icon only, with a shortcut",
  beforeEach: onPlatform("mac"),
  render: () => <Button icon={ChevronRight} label="Next Finding" shortcut="Mod+]" />,
  play: async ({ canvas, userEvent }) => {
    const button = canvas.getByRole("button", { name: "Next Finding" });
    await expect(button).toHaveAttribute("aria-keyshortcuts", "Meta+]");
    await userEvent.tab();
    const tooltip = await screen.findByText("Next Finding");
    await waitFor(() => expect(tooltip).toBeVisible());
    // Its shortcut follows, with ⌘ drawn on its cap rather than written.
    const caps = [...tooltip.querySelectorAll("kbd kbd")];
    await expect(
      caps.map((cap) => (cap.querySelector("svg") === null ? cap.textContent : "⌘")),
    ).toEqual(["⌘", "]"]);
  },
};

/** A small button fits a dense header or toolbar. */
export const Small: Story = {
  render: () => (
    <Inline gap={2} align="center">
      <Button size="small" icon={ChevronLeft} label="Previous Finding" />
      <Button size="small" icon={ChevronRight} label="Next Finding" />
      <Button size="small" icon={GitCompareArrows}>
        Compare after a Change
      </Button>
    </Inline>
  ),
  play: async ({ canvas, canvasElement }) => {
    const heights = canvas.getAllByRole("button").map((button) => getComputedStyle(button).height);
    const small = resolvedLength("sizes.controlSmall", canvasElement);
    await expect(heights).toEqual([small, small, small]);
  },
};

/**
 * While the action it started is under way, it says so, turns in place of
 * its icon and ignores clicks, without fading. It keeps focus, so a person
 * pressing Enter doesn't lose their place.
 */
export const Pending: Story = {
  args: { tone: "primary", pending: true, icon: GitCompareArrows, children: "Starting…" },
  play: async ({ args, canvas, userEvent }) => {
    const button = canvas.getByRole("button", { name: "Starting…" });
    await expect(button).toHaveAttribute("aria-disabled", "true");
    await expect(getComputedStyle(button).opacity).toBe("1");
    await expect(getComputedStyle(button).cursor).toBe("progress");
    await expect(button.querySelector("svg")).toHaveClass("lucide-loader-circle");
    await expect(getComputedStyle(button.querySelector("svg")!).animationName).toBe("spin");
    await userEvent.click(button);
    await expect(args.onClick).not.toHaveBeenCalled();
    await userEvent.tab();
    await expect(button).toHaveFocus();
  },
};

/** An action that isn't available yet. It fades and ignores clicks. */
export const Disabled: Story = {
  args: { tone: "primary", disabled: true },
  play: async ({ args, canvas, userEvent }) => {
    const button = canvas.getByRole("button", { name: "Start Investigation" });
    await expect(button).toBeDisabled();
    await expect(getComputedStyle(button).opacity).toBe(token("opacity.disabled"));
    await userEvent.click(button);
    await expect(args.onClick).not.toHaveBeenCalled();
  },
};

/** Hovering an icon-only button shows its name after a moment, and leaving hides it. */
export const IconOnlyHovered: Story = {
  // Tests behaviour only: off the sidebar and docs page, still tested.
  tags: ["!dev", "!autodocs"],
  render: () => <Button icon={ChevronRight} label="Next Finding" />,
  play: async ({ canvas, userEvent }) => {
    const button = canvas.getByRole("button", { name: "Next Finding" });
    await userEvent.hover(button);
    const tooltip = await screen.findByText("Next Finding");
    await waitFor(() => expect(tooltip).toBeVisible());
    await userEvent.unhover(button);
    await waitFor(() => expect(screen.queryByText("Next Finding")).toBeNull());
    await userEvent.hover(button);
    await waitFor(() => expect(screen.getByText("Next Finding")).toBeVisible());
  },
};
