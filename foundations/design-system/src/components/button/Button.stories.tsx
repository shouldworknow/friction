import type { Meta, StoryObj } from "@storybook/react-vite";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { expect, fn, screen, waitFor } from "storybook/test";

import { Inline } from "../layout/Layout.tsx";
import { onPlatform, settled } from "../testing.ts";
import { conceptIcons } from "../icon/concepts.ts";
import { Button } from "./Button.tsx";

const meta = {
  title: "Components/Actions/Button",
  component: Button,
  args: { children: "Start investigation", onClick: fn() },
  argTypes: {
    icon: {
      control: "select",
      options: ["None", "Comparison", "ChevronRight"],
      mapping: { None: undefined, Comparison: conceptIcons.Comparison, ChevronRight },
    },
  },
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Try each prop. */
export const Playground: Story = {};

/** The one action that completes a dialog or form. Views use secondary actions. */
export const Primary = {
  args: { emphasis: "primary" },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button"));
  },
} satisfies Story;

/**
 * Every other action. The default. Its own fill raises it, with a quiet edge
 * and a soft shadow, since its label already says what it is: in dark, a
 * step lighter than a dialog's. Focus tints it and underlines its label.
 */
export const Secondary: Story = {
  args: { children: "Compare" },
  play: async ({ userEvent }) => {
    await userEvent.tab();
    await settled();
  },
};

/**
 * An action within something else, which already shows where it is, such as
 * a toast's "Undo". It has no edge or fill until hovered.
 */
export const Plain = {
  args: { emphasis: "plain", children: "Undo" },
  play: async ({ userEvent }) => {
    await userEvent.tab();
    await settled();
  },
} satisfies Story;

/**
 * Confirms an action that can't be undone, such as deleting an
 * investigation, in place of a primary one.
 */
export const Destructive = {
  args: { emphasis: "destructive", children: "Delete investigation" },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button"));
  },
} satisfies Story;

/** An icon leads the label when it helps recognize the action at a glance. */
export const WithIcon = {
  name: "With an icon",
  args: { children: "Compare after a change", icon: conceptIcons.Comparison },
} satisfies Story;

/**
 * An icon alone, for familiar actions in a toolbar, such as moving to the
 * next finding. Its label names it for assistive technologies.
 */
export const IconOnly = {
  name: "Icon only",
  render: () => <Button icon={ChevronRight} label="Next finding" />,
  play: async ({ userEvent }) => {
    await userEvent.tab();
    await waitFor(() => expect(screen.getByText("Next finding")).toBeVisible());
    await settled();
  },
} satisfies Story;

/**
 * Keys that do the same show in its tooltip, as the person's platform names
 * them, and assistive technologies hear them with its name.
 */
export const IconOnlyWithShortcut = {
  name: "Icon only, with a shortcut",
  beforeEach: onPlatform("mac"),
  render: () => <Button icon={Search} label="Search" shortcut="Mod+K" />,
  play: async ({ userEvent }) => {
    await userEvent.tab();
    await waitFor(() => expect(screen.getByText("Search")).toBeVisible());
    await settled();
  },
} satisfies Story;

/** A small button fits a dense header or toolbar. */
export const Small = {
  render: () => (
    <Inline gap={2} align="center">
      <Button size="small" icon={ChevronLeft} label="Previous finding" />
      <Button size="small" icon={ChevronRight} label="Next finding" />
      <Button size="small" icon={conceptIcons.Comparison}>
        Compare after a change
      </Button>
    </Inline>
  ),
} satisfies Story;

/**
 * While the action it started is under way, it says so, turns in place of
 * its icon and ignores clicks, without fading. It keeps focus, so a person
 * pressing Enter doesn't lose their place.
 */
export const Pending = {
  args: {
    emphasis: "primary",
    pending: true,
    icon: conceptIcons.Comparison,
    children: "Starting…",
  },
  play: async ({ userEvent }) => {
    await userEvent.tab();
    await settled();
  },
} satisfies Story;

/** An action that isn't available yet. It fades and ignores clicks. */
export const Disabled = {
  args: { emphasis: "primary", disabled: true },
} satisfies Story;
