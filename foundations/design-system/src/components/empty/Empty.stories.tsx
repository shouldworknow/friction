import type { Meta, StoryObj } from "@storybook/react-vite";
import { FilterX, Play, Plus } from "lucide-react";
import { expect } from "storybook/test";

import { Button } from "../button/Button.tsx";
import { conceptIcons } from "../icon/concepts.ts";
import { middle, resolvedColor, resolvedLength, systemColor, whenForced } from "../testing.ts";
import { Empty } from "./Empty.tsx";
import { expectDrawingInPlace } from "./placement.ts";

const meta = {
  title: "Components/Empty",
  component: Empty,
  tags: ["draft"],
  argTypes: {
    icon: {
      control: "select",
      options: ["None", "Run", "Finding"],
      mapping: { None: undefined, Run: conceptIcons.Run, Finding: conceptIcons.Finding },
    },
    action: {
      control: "select",
      options: ["None", "Button"],
      mapping: {
        None: undefined,
        Button: (
          <Button size="small" icon={Play}>
            Start a Run
          </Button>
        ),
      },
    },
  },
} satisfies Meta<typeof Empty>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Try each prop. */
export const Playground: Story = {
  args: {
    icon: conceptIcons.Run,
    title: "No Runs yet",
    description: "Runs appear here once the Investigation starts.",
  },
};

/**
 * A whole view with nothing yet draws what will fill it, marked with the
 * view's icon, and offers the one action that fills it. What it says reads
 * from the drawing's edge, in a block centered in the view.
 */
export const NothingYet: Story = {
  name: "Nothing yet",
  args: {
    icon: conceptIcons.Finding,
    title: "No Findings yet",
    description:
      "Friction looks for Findings once the first Run finishes. Start an Investigation to run a Scenario.",
    action: (
      <Button size="small" icon={Plus}>
        Start an Investigation
      </Button>
    ),
  },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvasElement.querySelector(".empty__drawing")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    await expectDrawingInPlace(canvasElement);
    // One leading edge for the words and the action.
    const title = canvas.getByText("No Findings yet");
    const action = canvas.getByRole("button", { name: "Start an Investigation" });
    await expect(action.getBoundingClientRect().left).toBe(title.getBoundingClientRect().left);
    // Its action follows the words rather than leading: a small button, with
    // an icon that says what it does at a glance.
    await expect(`${action.offsetHeight}px`).toBe(
      resolvedLength("sizes.controlSmall", canvasElement),
    );
    await expect(action.querySelector("svg")).not.toBeNull();
    // The block sits in the middle of the view.
    const root = canvasElement.querySelector(".empty__root")!.getBoundingClientRect();
    const view = canvasElement.getBoundingClientRect();
    await expect(Math.abs(root.left - view.left - (view.right - root.right))).toBeLessThan(1);
    await expect(getComputedStyle(canvas.getByText(/first Run finishes/u)).color).toBe(
      whenForced(systemColor("CanvasText"), resolvedColor("text.muted", canvasElement)),
    );
  },
};

/** Without an icon, the front card holds a line in its place. */
export const WithoutAnIcon: Story = {
  name: "Without an icon",
  args: {
    title: "No Investigations yet",
    description: "An Investigation runs a Scenario several times and finds what got in the way.",
    action: (
      <Button size="small" icon={Plus}>
        Start an Investigation
      </Button>
    ),
  },
  play: async ({ canvasElement }) => {
    await expectDrawingInPlace(canvasElement);
  },
};

/**
 * A filtered view with nothing left says so, and offers to clear the
 * filters, which stay in view above it.
 */
export const NoResults: Story = {
  name: "No results",
  args: {
    kind: "noResults",
    title: "No Findings match your filters",
    description: "Try fewer filters, or clear them to see every Finding.",
    action: (
      <Button size="small" icon={FilterX}>
        Clear filters
      </Button>
    ),
  },
  play: async ({ canvasElement }) => {
    await expectDrawingInPlace(canvasElement);
  },
};

/**
 * Within part of a view, such as a pane or a table, it says so inline: in a
 * row, with its action at the end, and no drawing. A table's message is
 * inline already.
 */
export const Inline: Story = {
  args: {
    layout: "inline",
    kind: "noResults",
    title: "No Runs match your filters",
    description: "Clear them to see every Run.",
    action: (
      <Button size="small" icon={FilterX}>
        Clear filters
      </Button>
    ),
  },
  play: async ({ canvas, canvasElement }) => {
    // No drawing, and no icon of its own: only a failure has one inline.
    await expect(canvasElement.querySelector(".empty__drawing, .empty__icon")).toBeNull();
    const title = canvas.getByText("No Runs match your filters");
    const action = canvas.getByRole("button", { name: "Clear filters" });
    const root = canvasElement.querySelector(".empty__root")!.getBoundingClientRect();
    // Words from the start, the action at the end, level with the words.
    await expect(action.getBoundingClientRect().left).toBeGreaterThan(
      title.getBoundingClientRect().right,
    );
    await expect(root.right - action.getBoundingClientRect().right).toBe(
      title.getBoundingClientRect().left - root.left,
    );
    const words = canvasElement.querySelector(".empty__words")!;
    await expect(Math.abs(middle(action) - middle(words))).toBeLessThan(1);
  },
};
