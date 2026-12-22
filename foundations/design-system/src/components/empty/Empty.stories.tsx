import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { Button } from "../button/Button.tsx";
import { conceptIcons } from "../icon/concepts.ts";
import { middle, resolvedColor, systemColor, whenForced } from "../testing.ts";
import { Empty } from "./Empty.tsx";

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
      mapping: { None: undefined, Button: <Button>Start a Run</Button> },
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
    action: <Button tone="primary">Start an Investigation</Button>,
  },
  play: async ({ canvas, canvasElement }) => {
    const drawing = canvasElement.querySelector(".empty__drawing")!;
    await expect(drawing).toHaveAttribute("aria-hidden", "true");
    const title = canvas.getByText("No Findings yet");
    const action = canvas.getByRole("button", { name: "Start an Investigation" });
    // One leading edge for the drawing, the words and the action.
    const edge = drawing.getBoundingClientRect().left;
    await expect(title.getBoundingClientRect().left).toBe(edge);
    await expect(action.getBoundingClientRect().left).toBe(edge);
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
    action: <Button>Start an Investigation</Button>,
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
    action: <Button>Clear filters</Button>,
  },
};

/**
 * Within part of a view, such as a panel, it says so in a row, with its
 * action at the end, and draws nothing. A table's message is a panel
 * already.
 */
export const InAPanel: Story = {
  name: "In a panel",
  args: {
    size: "panel",
    kind: "noResults",
    title: "No Runs match your filters",
    description: "Clear them to see every Run.",
    action: <Button size="small">Clear filters</Button>,
  },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvasElement.querySelector("svg")).toBeNull();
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
